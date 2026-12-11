"use strict";
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { createHash, randomBytes, randomInt } = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const [mode, targetArgument, systemId, postgresBin] = process.argv.slice(2);
const read = name => fs.readFileSync(path.join(__dirname, name), "utf8").replace(/\r\n/g, "\n");
const publicTables = ["mandarin_character_examples", "memory_palace_cards"];
const otherTables = ["mandarin_entries", "mandarin_entry_links", "mandarin_exposures", "mandarin_review_events", "mandarin_review_states"];
const pairs = [...publicTables.flatMap(t => [[t, "anon"], [t, "authenticated"]]),
  ...otherTables.map(t => [t, "authenticated"])];
const expectedPairs = pairs.map(row => row.join("/")).sort();
const proposals = [
  ["revoke-legacy-truncate.proposed.sql", /^revoke truncate on table\s+([\w.,\s]+?)\s+from\s+([\w,\s]+) restrict$/],
  ["restore-legacy-truncate.rollback.proposed.sql", /^grant truncate on table\s+([\w.,\s]+?)\s+to\s+([\w,\s]+)$/],
].map(([filename, pattern]) => {
  const sql = read(filename);
  const parts = sql.replace(/^--.*$/gm, "").split(";").map(s => s.trim()).filter(Boolean);
  assert.equal(parts.length, 4);
  assert.equal(parts[0], "begin");
  assert.equal(parts[3], "commit");
  const checked = parts.slice(1, 3).flatMap(statement => {
    const match = statement.match(pattern);
    assert.ok(match, filename + " has an unexpected statement");
    return match[1].split(",").flatMap(raw => {
      const table = raw.trim();
      assert.match(table, /^public\.[a-z_]+$/);
      return match[2].split(",").map(role => table.slice(7) + "/" + role.trim());
    });
  }).sort();
  assert.deepEqual(checked, expectedPairs, filename + " is outside the reviewed scope");
  return sql;
});

const snapshot = read("../../schema.sql").replace(/^-- ?/gm, "");
const fixture = read("acl-rehearsal-fixture.sql").split(/^-- (?:SETUP|DATABASE|DATA|BEHAVIOR)\n/gm);
assert.equal(fixture.length, 5);
const [, roleSetup, setup, seed, behavior] = fixture;
const tables = [...snapshot.matchAll(/^CREATE TABLE public\.(\w+) \([\s\S]*?^\);$/gm)];
assert.equal(tables.length, 14);
const statements = snapshot.split(/\n{2,}/).map(s => s.trim());
const constraints = statements.filter(s => /^ALTER TABLE public\.\w+ ADD CONSTRAINT\b/.test(s));
const foreignKeys = constraints.filter(s => s.includes(" FOREIGN KEY "));
const tableRules = statements.filter(s =>
  /^CREATE (?:UNIQUE )?INDEX .* ON public\.|^CREATE POLICY\b|^ALTER TABLE public\.\w+ ENABLE ROW LEVEL SECURITY;|^GRANT .* ON TABLE public\./.test(s));
const routines = [...snapshot.matchAll(/^CREATE OR REPLACE FUNCTION public\.(\w+)\([\s\S]*?^\$function\$;$/gm)];
const signatures = [
  "get_man_published_lesson_catalog()",
  "review_man_vocabulary_submission(uuid,integer,uuid,text,jsonb,jsonb,jsonb,jsonb,jsonb,uuid,text,jsonb)",
  "save_man_included_lesson(uuid,text,text,integer,text,boolean,uuid[],jsonb)",
  "stage_man_learner_vocabulary(uuid,jsonb,text,text)",
];
assert.deepEqual(routines.map(([, name]) => name).sort(), signatures.map(s => s.split("(")[0]));
const relations = tables.map(([, name]) => "public." + name);
// The canonical snapshot can advance after this rehearsal. Seed the audited
// historical grants in the guarded local fixture transaction in either case.
const baselineGrants = proposals[1].replace(/^--.*$/gm, "").split(";")
  .map(statement => statement.trim()).filter(statement => statement.startsWith("grant truncate"))
  .map(statement => statement + ";");
const install = [
  "begin;", setup, ...tables.map(([sql]) => sql),
  ...constraints.filter(s => !foreignKeys.includes(s)), ...foreignKeys,
  "revoke all on " + relations.join(", ") + " from anon, authenticated, service_role;",
  ...tableRules, ...baselineGrants, ...routines.map(([sql]) => sql),
  ...signatures.flatMap(signature => [
    "revoke execute on function public." + signature + " from public;",
    "grant execute on function public." + signature + " to " +
      (signature.startsWith("get_man_") ? "anon, authenticated, service_role;" : "service_role;"),
  ]),
  seed, "commit;",
].join("\n");

if (mode === "--check") {
  console.log("Verified nine role/table pairs and prepared 14 documentary tables, four routines and synthetic fixtures.");
  process.exit(0);
}

assert.ok(mode === "--run" || mode === "--resume");
assert.ok(targetArgument && systemId && postgresBin, "Supply verified data directory, system ID, and bin directory");
assert.match(systemId, /^\d{19}$/);
const target = fs.realpathSync(targetArgument);
assert.equal(path.dirname(target).toLowerCase(), fs.realpathSync(os.tmpdir()).toLowerCase());
assert.match(path.basename(target), /^mycello-acl-rehearsal-[a-f0-9]{32}$/);
assert.equal(fs.readFileSync(path.join(target, "PG_VERSION"), "utf8").trim(), "17");

let password;

function exec(name, args, input, extraEnv = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^PG/i.test(key)));
  const controlLog = path.join(target, "acl-rehearsal-control.log");
  const control = name === "pg_ctl" ? fs.openSync(controlLog, "a") : null;
  let proc;
  try {
    proc = spawnSync(path.join(postgresBin, name + ".exe"), args, {
      cwd: target, encoding: "utf8", input, windowsHide: true, timeout: 45000,
      env: { ...env, LC_ALL: "C", ...extraEnv },
      stdio: control === null ? undefined : ["ignore", control, control],
    });
  } finally {
    if (control !== null) fs.closeSync(control);
  }
  if (proc.error) throw proc.error;
  const output = control === null ? proc.stdout + "\n" + proc.stderr
    : fs.readFileSync(controlLog, "utf8").split(/\r?\n/).slice(-8).join("\n");
  if (proc.status !== 0 || /(?:ERROR|FATAL|PANIC):/.test(output)) {
    throw new Error(name + " failed\n" + (password ? output.replaceAll(password, "[redacted]") : output));
  }
  return output;
}
function checkTarget() {
  assert.ok(!fs.existsSync(path.join(target, "postmaster.pid")), "Target is running");
  const control = exec("pg_controldata", [target]);
  assert.match(control, new RegExp("Database system identifier:\\s+" + systemId + "\\b"));
  assert.match(control, /Database cluster state:\s+shut down\s*$/m);
}
function offlineSql(input) {
  checkTarget();
  // Single-user mode opens no listener. -j uses a semicolon and blank line to end a command.
  return exec("postgres", ["--single", "-D", target, "-j", "-c", "client_encoding=UTF8",
    "-c", "search_path=public", "-c", "log_min_error_statement=panic", "postgres"],
  input.trim().replace(/\n[ \t]*\n/g, "\n") + "\n\n");
}
function result(expression, query = sql) {
  const line = query("select 'ACL_RESULT_' || encode(convert_to((" + expression + ")::text,'UTF8'),'hex');");
  const match = line.match(/ACL_RESULT_([0-9a-f]+)/);
  assert.ok(match, "PostgreSQL did not return a fingerprint");
  return JSON.parse(Buffer.from(match[1], "hex").toString("utf8"));
}

assert.deepEqual(result(`jsonb_build_object('db',current_database(),'role',current_user,
  'open',inet_server_addr() is not null,'id',(select system_identifier::text from pg_control_system()),
  'fresh',not exists(select 1 from pg_class where relnamespace='public'::regnamespace and relkind='r'),
  'fixture',to_regclass('public.acl_fixture_children') is not null)`, offlineSql),
{ db: "postgres", role: "postgres", open: false, id: systemId, fresh: mode === "--run", fixture: mode === "--resume" });

const port = String(randomInt(49152, 65536));
const fixtureDatabase = "acl_rehearsal_" + randomBytes(6).toString("hex");
function sql(input, database = fixtureDatabase) {
  assert.ok(database === fixtureDatabase || database === "postgres");
  const preflight = `do $$ begin
    if current_database() <> '${database}' or current_user <> 'postgres'
      or inet_server_addr() is distinct from '127.0.0.1'::inet
      or (select system_identifier::text from pg_control_system()) <> '${systemId}'
    then raise exception 'Isolated rehearsal connection identity mismatch'; end if;
  end $$;`;
  return exec("psql", ["-X", "-w", "-qAt", "-v", "ON_ERROR_STOP=1",
    "-d", "host=127.0.0.1 port=" + port + " dbname=" + database + " user=postgres connect_timeout=5 sslmode=disable"],
  preflight + "\n" + input, { PGPASSWORD: password, PGCLIENTENCODING: "UTF8" });
}

const rowFingerprints = [...relations, "public.acl_fixture_profiles", "public.acl_fixture_children", "auth.users"]
  .map(table => "'" + table + "',(select jsonb_build_array(count(*),md5(coalesce(string_agg(to_jsonb(t)::text,',' order by to_jsonb(t)::text),''))) from " + table + " t)")
  .join(",");
const catalog = `(select jsonb_build_object(
    'tables', (select jsonb_object_agg(c.relname, jsonb_build_object(
      'acl', (select jsonb_agg(jsonb_build_array(pg_get_userbyid(a.grantor),a.grantee::regrole::text,a.privilege_type,a.is_grantable)
                      order by pg_get_userbyid(a.grantor),a.grantee::regrole::text,a.privilege_type)
                from aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a),
      'owner',pg_get_userbyid(c.relowner),'rls',c.relrowsecurity,'forced',c.relforcerowsecurity,
      'normalOid',c.oid >= 16384,
      'effective',(select jsonb_object_agg(r,(select jsonb_object_agg(p,jsonb_build_array(
                      has_table_privilege(r,c.oid,p),has_table_privilege(r,c.oid,p || ' WITH GRANT OPTION')))
                      from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p))
                    from unnest(array['postgres','anon','authenticated','service_role','authenticator']) r),
      'columns',(select jsonb_agg(jsonb_build_array(attname,attacl) order by attnum)
                   from pg_attribute where attrelid=c.oid and attnum>0 and not attisdropped),
      'constraints',(select jsonb_agg(jsonb_build_array(conname,pg_get_constraintdef(oid),convalidated) order by conname)
                       from pg_constraint where conrelid=c.oid),
      'policies',(select jsonb_agg(to_jsonb(p) order by policyname) from pg_policies p
                    where p.schemaname='public' and p.tablename=c.relname)))
       from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'),
    'defaults',(select jsonb_agg(jsonb_build_array(defaclrole::regrole::text,defaclnamespace::regnamespace::text,defaclacl)
                             order by defaclrole::regrole::text) from pg_default_acl where defaclobjtype='r'),
    'memberships',(select jsonb_agg(jsonb_build_array(member::regrole::text,roleid::regrole::text,
                         inherit_option,set_option,admin_option) order by member::regrole::text,roleid::regrole::text)
                      from pg_auth_members where member::regrole::text in ('anon','authenticated','authenticator','service_role')
                        or roleid::regrole::text in ('anon','authenticated')),
    'routines',(select jsonb_agg(jsonb_build_array(proname,proacl,prosecdef,md5(pg_get_functiondef(oid))) order by proname)
                   from pg_proc where pronamespace='public'::regnamespace),
    'rows',jsonb_build_object(` + rowFingerprints + `)))`;

function rehearse() {
  if (mode === "--run") sql(roleSetup, "postgres");
  sql("create database " + fixtureDatabase + " template template0;", "postgres");
  sql(install);
  const baseline = result(catalog);
  const productionCounts = {
    mandarin_character_examples: [3, 1], mandarin_entries: [5, 4], mandarin_entry_links: [6, 4],
    mandarin_exposures: [4, 4], mandarin_review_events: [5, 3], mandarin_review_states: [10, 4],
    memory_palace_cards: [3, 1],
  };
  for (const table of [...publicTables, ...otherTables]) {
    const entry = baseline.tables[table];
    const roles = publicTables.includes(table) ? ["anon", "authenticated", "postgres", "service_role"]
      : ["authenticated", "postgres", "service_role"];
    assert.equal(entry.owner, "postgres");
    assert.equal(entry.rls, true);
    assert.equal(entry.forced, false);
    assert.equal(entry.normalOid, true);
    assert.deepEqual([entry.constraints.length, entry.policies.length], productionCounts[table]);
    assert.equal(entry.acl.length, roles.length * 8);
    assert.deepEqual([...new Set(entry.acl.map(a => a[1]))].sort(), roles);
    assert.ok(entry.acl.every(a => a[0] === "postgres" && a[3] === false));
    for (const role of ["anon", "authenticated", "service_role"]) {
      assert.deepEqual(entry.effective[role].TRUNCATE, [roles.includes(role), false]);
    }
  }
  assert.deepEqual(baseline.defaults.map(([grantor, schema, acl]) => [grantor, schema, [...acl].sort()]),
    ["postgres", "supabase_admin"].map(grantor => [grantor, "public",
      ["anon", "authenticated", "postgres", "service_role"].map(role => role + "=arwdDxtm/" + grantor)]));
  assert.deepEqual(baseline.memberships, [
    ["authenticator", "anon", false, true, false], ["authenticator", "authenticated", false, true, false],
    ["authenticator", "service_role", false, true, false], ["postgres", "anon", true, true, true],
    ["postgres", "authenticated", true, true, true],
  ]);
  sql(behavior);
  assert.deepEqual(result(catalog), baseline, "Baseline behavior changed fixtures");

  const expected = structuredClone(baseline);
  for (const [table, role] of pairs) {
    const entry = expected.tables[table];
    entry.acl = entry.acl.filter(a => !(a[1] === role && a[2] === "TRUNCATE"));
    entry.effective[role].TRUNCATE = [false, false];
  }
  sql(proposals[0]);
  let corrected;
  let restored;
  try {
    corrected = result(catalog);
    assert.deepEqual(corrected, expected, "Correction differed from the nine-grant scope");
    sql(behavior);
    assert.deepEqual(result(catalog), corrected, "Corrected behavior changed fixtures");
  } finally {
    sql(proposals[1]);
    restored = result(catalog);
    assert.deepEqual(restored, baseline, "Rollback did not restore the complete fingerprint");
  }
  sql(behavior);
  assert.deepEqual(result(catalog), baseline, "Rollback behavior changed fixtures");

  const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
  console.log(JSON.stringify({
    systemId, fixtureDatabase, baseline: digest(baseline), corrected: digest(corrected), restored: digest(restored),
    fixtureCounts: Object.fromEntries(Object.entries(baseline.rows).map(([table, [count]]) => [table, count])),
    scopedTables: Object.fromEntries([...publicTables, ...otherTables].map(table => [table, {
      constraints: baseline.tables[table].constraints.length, policies: baseline.tables[table].policies.length,
      before: ["anon", "authenticated", "service_role"].map(r => baseline.tables[table].effective[r].TRUNCATE[0]),
      after: ["anon", "authenticated", "service_role"].map(r => corrected.tables[table].effective[r].TRUNCATE[0]),
      rollback: ["anon", "authenticated", "service_role"].map(r => restored.tables[table].effective[r].TRUNCATE[0]),
    }])),
    behavior: "Anonymous, authenticated and service SQL checks passed at baseline, after correction and after rollback.",
    finalState: "Verified rollback",
  }, null, 2));
}

// A normal backend is required for RLS. This separate HBA permits only the
// owner's synthetic role over IPv4 loopback, using a one-time in-memory secret.
const hba = path.join(target, "acl-rehearsal-hba.conf");
fs.writeFileSync(hba, "host postgres," + fixtureDatabase + " postgres 127.0.0.1/32 scram-sha-256\n");
password = randomBytes(32).toString("hex");
offlineSql("set password_encryption = 'scram-sha-256'; alter role postgres password '" + password + "';");
try {
  exec("pg_ctl", ["start", "-D", target, "-l", path.join(target, "acl-rehearsal-server.log"), "-w", "-t", "20",
    "-o", "-h 127.0.0.1 -p " + port + " -c hba_file=acl-rehearsal-hba.conf"]);
  rehearse();
} finally {
  if (fs.existsSync(path.join(target, "postmaster.pid"))) {
    exec("pg_ctl", ["stop", "-D", target, "-m", "fast", "-w", "-t", "20"]);
  }
  offlineSql("alter role postgres password null;");
  checkTarget();
  console.log("Isolated cluster shut down and temporary password cleared.");
}
