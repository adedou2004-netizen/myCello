# Mandarin vocabulary card inventory

Read-only Supabase audit, November 19, 2026. Source tables are `public.mandarin_entries` and `storage.objects` for `man_vocabularyCard`.

| Supabase inventory | Count |
| --- | ---: |
| Mandarin entries | 325 |
| Objects in `man_vocabularyCard` | 16 |
| PNG images in `man_vocabularyCard` | 15 |
| Empty-folder placeholders | 1 |
| PNGs matched to a live entry | 11 |
| PNGs whose headword has no live entry | 4 |
| Distinct entries covered by a bucket PNG | 10 |
| Entries with no matching PNG in the bucket | 315 |
| Direct references to bucket PNGs in checked database fields | 0 |

| Entry type | Total | With a card in this bucket | Without a card in this bucket |
| --- | ---: | ---: | ---: |
| character | 305 | 10 | 295 |
| expression | 4 | 0 | 4 |
| sentence | 16 | 0 | 16 |

All 15 PNGs matched local copies by filename, byte size, and one-part multipart ETag. The artwork supplied the printed headword and reading, which were checked against the live entries and their glosses. The reference check covered the three image fields in `mandarin_entries`, `memory_palace_cards.storage_path`, and the image URLs in the vocabulary asset, item, and list-item tables. Existing stroke diagrams and artwork from other locations are outside the bucket coverage count.

## Entries with a card in the bucket

| Headword | Pinyin | English | Bucket image | Note |
| --- | --- | --- | --- | --- |
| 帮 | bāng | help | `help_bang1.png` |  |
| 关 | guān | close | `close_guan1.png` |  |
| 黑 | hēi | black | `black_hei1.png` |  |
| 红 | hóng | red | `red_hong2.png` |  |
| 黄 | huáng | yellow | `yellow_huang2.png` |  |
| 见 | jiàn | see; meet | `see_jian4.png` |  |
| 蓝 | lán | blue | `blue_lan2.png` |  |
| 绿 | lǜ | green | `green_lu4.png` | The artwork reads **绿 lǜ**. The filename drops the umlaut; the card does not belong to 路 lù. |
| 天 | tiān | sky; day | `heaven_tian1.png`, `sky_tian1.png` | Both images show **天 tiān**. They cover the same row. |
| 休 | xiū | rest | `rest_xiu1.png` |  |

## Bucket cards with no live entry

| Printed headword | Bucket image |
| --- | --- |
| 苹果 | `apple_ping2-guo3.png` |
| 缺 | `lack_que1.png` |
| 日出 | `sunrise_ri4chu1.png` |
| 西瓜 | `watermelon_xi1-gua1.png` |

## Entries without a card in the bucket

Of the 315 entries below, 30 have existing artwork with a matching headword and sense under `mandarin-assets`. The local copy is visually confirmed, and the corresponding Supabase object exists. The linked 会 SVG also covers the live sense “can / know how to.” Check whether existing artwork meets the vocabulary-card requirements before generating another image. The other 284 entries had no matching artwork in the sources checked, including 16 entries typed as sentences. Bucket coverage alone does not determine whether a sentence needs a standalone vocabulary card.

### Characters (295)

| Headword | Pinyin | English | Existing artwork outside the bucket |
| --- | --- | --- | --- |
| 爱 | ài | love |  |
| 爸 | bà | dad |  |
| 把 | bǎ | disposal particle; hold |  |
| 八 | bā | eight |  |
| 白 | bái | white |  |
| 百 | bǎi | hundred |  |
| 半 | bàn | half |  |
| 班 | bān | class; work shift |  |
| 被 | bèi | passive marker |  |
| 北 | běi | north |  |
| 杯 | bēi | cup |  |
| 本 | běn | measure word for books |  |
| 笔 | bǐ | pen |  |
| 边 | biān | side |  |
| 别 | bié | do not; other |  |
| 病 | bìng | illness |  |
| 不 | bù | not |  |
| 才 | cái | only then; just |  |
| 菜 | cài | dish; vegetable |  |
| 茶 | chá | tea |  |
| 常 | cháng | often; common |  |
| 长 | cháng | long |  |
| 场 | chǎng | place; field |  |
| 车 | chē | vehicle |  |
| 吃 | chī | eat |  |
| 出 | chū | exit; go out |  |
| 穿 | chuān | wear; pass through |  |
| 床 | chuáng | bed |  |
| 窗 | chuāng | window |  |
| 春 | chūn | spring |  |
| 次 | cì | time; occurrence |  |
| 从 | cóng | from; follow |  |
| 大 | dà | big |  |
| 带 | dài | bring; carry |  |
| 但 | dàn | but |  |
| 蛋 | dàn | egg |  |
| 到 | dào | arrive; to |  |
| 道 | dào | way; know |  |
| 得 | de | complement particle |  |
| 的 | de | possessive particle | Local `possessive-particle_de.png`. Supabase `mandarin-assets/possessive-particle_de.png`. |
| 等 | děng | wait; etc. |  |
| 弟 | dì | younger brother |  |
| 第 | dì | ordinal prefix |  |
| 电 | diàn | electricity |  |
| 店 | diàn | shop |  |
| 点 | diǎn | o’clock; point |  |
| 东 | dōng | east |  |
| 冬 | dōng | winter |  |
| 都 | dōu | all; both |  |
| 读 | dú | read | Local `mem_read2.png`. Supabase `mandarin-assets/mem_read.png`. |
| 肚 | dù | belly |  |
| 短 | duǎn | short |  |
| 对 | duì | correct; toward |  |
| 多 | duō | many; much |  |
| 鹅 | é | goose |  |
| 饿 | è | hungry |  |
| 儿 | ér | son; child |  |
| 二 | èr | two | Local `two_er4.png`. Supabase `mandarin-assets/two_er.png`. |
| 耳 | ěr | ear |  |
| 饭 | fàn | cooked rice; meal |  |
| 房 | fáng | room; house |  |
| 放 | fàng | put; release |  |
| 飞 | fēi | fly |  |
| 分 | fēn | minute; divide |  |
| 风 | fēng | wind |  |
| 服 | fú | clothing; serve |  |
| 该 | gāi | should |  |
| 肝 | gān | liver |  |
| 刚 | gāng | just now |  |
| 高 | gāo | tall; high |  |
| 个 | gè | general measure word |  |
| 哥 | gē | older brother |  |
| 给 | gěi | give; for |  |
| 跟 | gēn | with; follow |  |
| 更 | gèng | more; even more |  |
| 工 | gōng | work; labor |  |
| 馆 | guǎn | building; hall |  |
| 国 | guó | country |  |
| 过 | guò | pass; experiential particle |  |
| 果 | guǒ | fruit |  |
| 还 | hái | still; also |  |
| 汉 | hàn | Han; Chinese |  |
| 号 | hào | number; date |  |
| 好 | hǎo | good |  |
| 和 | hé | and; with |  |
| 喝 | hē | drink | Local `drink_he1.png`. Supabase `mandarin-assets/drink_he.png`. |
| 很 | hěn | very |  |
| 后 | hòu | back; after |  |
| 话 | huà | speech; phone |  |
| 换 | huàn | change; exchange |  |
| 欢 | huān | joyous |  |
| 回 | huí | return | Local `return_hui2.png`. Supabase `mandarin-assets/return_hui.png`. |
| 会 | huì | can; know how to | The linked and bundled `memory-palace/hui.svg` covers the live sense. Local `meet_hui4.png` covers a different sense. |
| 或 | huò | or |  |
| 火 | huǒ | fire |  |
| 几 | jǐ | how many |  |
| 机 | jī | machine |  |
| 鸡 | jī | chicken |  |
| 家 | jiā | home; family | Local `home_jia1.png`. Supabase `mandarin-assets/home_jia-v2.png`. |
| 叫 | jiào | call; be called |  |
| 脚 | jiǎo | foot |  |
| 姐 | jiě | older sister |  |
| 近 | jìn | near |  |
| 进 | jìn | enter |  |
| 今 | jīn | today; present |  |
| 经 | jīng | pass through; already (part) |  |
| 旧 | jiù | old; used |  |
| 九 | jiǔ | nine |  |
| 觉 | jué | feel; perceive |  |
| 开 | kāi | open; start |  |
| 看 | kàn | look; watch |  |
| 可 | kě | can; may |  |
| 口 | kǒu | mouth |  |
| 哭 | kū | cry |  |
| 块 | kuài | piece; yuan |  |
| 快 | kuài | fast |  |
| 筷 | kuài | chopstick (in 筷子) |  |
| 来 | lái | come | Local `come_lai2.png`. Supabase `mandarin-assets/come_lai.png`. |
| 老 | lǎo | old |  |
| 了 | le | completed-action particle |  |
| 累 | lèi | tired |  |
| 冷 | lěng | cold |  |
| 离 | lí | leave; away from |  |
| 里 | lǐ | inside |  |
| 脸 | liǎn | face |  |
| 两 | liǎng | two (before measure words) |  |
| 零 | líng | zero |  |
| 六 | liù | six |  |
| 路 | lù | road |  |
| 旅 | lǚ | travel |  |
| 吗 | ma | question particle |  |
| 妈 | mā | mom |  |
| 卖 | mài | sell |  |
| 买 | mǎi | buy |  |
| 慢 | màn | slow |  |
| 忙 | máng | busy |  |
| 么 | me | what (part) |  |
| 没 | méi | not have; not |  |
| 妹 | mèi | younger sister | Local `younger-sister_mei4.png`. Supabase `mandarin-assets/younger-sister_mei.png`. |
| 每 | měi | every |  |
| 们 | men | plural marker |  |
| 门 | mén | door |  |
| 米 | mǐ | rice |  |
| 面 | miàn | noodles; face |  |
| 名 | míng | name |  |
| 明 | míng | bright; next |  |
| 木 | mù | tree; wood |  |
| 拿 | ná | take; hold |  |
| 那 | nà | that | Local `that_na4.png`. Supabase `mandarin-assets/that_na.png`. |
| 哪 | nǎ | which | Local `which_na3.png`. Supabase `mandarin-assets/which_na.png`. |
| 南 | nán | south |  |
| 难 | nán | difficult |  |
| 脑 | nǎo | brain |  |
| 呢 | ne | question particle |  |
| 能 | néng | can; be able to |  |
| 你 | nǐ | you |  |
| 年 | nián | year |  |
| 女 | nǚ | woman; daughter |  |
| 胖 | pàng | plump; fat |  |
| 跑 | pǎo | run | Local `run_pao3.png`. Supabase `mandarin-assets/run_pao.png`. |
| 朋 | péng | friend (part) |  |
| 票 | piào | ticket |  |
| 起 | qǐ | rise; start |  |
| 七 | qī | seven |  |
| 期 | qī | period; week |  |
| 前 | qián | front; before |  |
| 钱 | qián | money |  |
| 千 | qiān | thousand |  |
| 请 | qǐng | please; invite |  |
| 秋 | qiū | autumn |  |
| 去 | qù | go | Local `go_qu4.png`. Supabase `mandarin-assets/go_qu.png`. |
| 让 | ràng | let; allow |  |
| 热 | rè | hot |  |
| 人 | rén | person | Local `person_ren2.png`. Supabase `mandarin-assets/person_ren.png`. |
| 日 | rì | sun; day |  |
| 肉 | ròu | meat |  |
| 入 | rù | enter |  |
| 三 | sān | three | Local `three_san1.png`. Supabase `mandarin-assets/three_san.png`. |
| 色 | sè | color |  |
| 山 | shān | mountain |  |
| 上 | shàng | up; above |  |
| 少 | shǎo | few; little |  |
| 谁 | shéi | who | Local `who_shei2.png`. Supabase `mandarin-assets/who_shei.png`. |
| 什 | shén | what (part) |  |
| 身 | shēn | body |  |
| 生 | shēng | life; student |  |
| 十 | shí | ten | Local `ten_shi2.png`. Supabase `mandarin-assets/ten_shi.png`. |
| 时 | shí | time; hour |  |
| 事 | shì | matter; thing |  |
| 是 | shì | to be | Local `be_shi4.png`. Supabase `mandarin-assets/to-be_shi.png`. |
| 师 | shī | teacher |  |
| 手 | shǒu | hand |  |
| 树 | shù | tree |  |
| 书 | shū | book |  |
| 睡 | shuì | sleep |  |
| 水 | shuǐ | water |  |
| 说 | shuō | speak | Local `speak_shuo1.png`. Supabase `mandarin-assets/speak_shuo.png`. |
| 四 | sì | four |  |
| 司 | sī | manage; company (part) |  |
| 送 | sòng | give; deliver |  |
| 所 | suǒ | place; that which |  |
| 他 | tā | he; him |  |
| 她 | tā | she; her |  |
| 太 | tài | too; very |  |
| 田 | tián | field | Local `field_tian2.png`. Supabase `mandarin-assets/field_tian.png`. |
| 听 | tīng | listen | Local `listen_ting1.png`. Supabase `mandarin-assets/listen_ting.png`. |
| 同 | tóng | same; together |  |
| 头 | tóu | head |  |
| 土 | tǔ | earth; soil | Local `soil_tu3.png`. Supabase `mandarin-assets/soil_tu.png`. |
| 腿 | tuǐ | leg |  |
| 外 | wài | outside |  |
| 玩 | wán | play |  |
| 万 | wàn | ten thousand |  |
| 晚 | wǎn | late; evening |  |
| 网 | wǎng | net; internet |  |
| 为 | wèi | for; because of |  |
| 问 | wèn | ask |  |
| 我 | wǒ | I; me | Local `me_wo3.png`. Supabase `mandarin-assets/me_wo.png`. |
| 五 | wǔ | five |  |
| 午 | wǔ | noon |  |
| 洗 | xǐ | wash |  |
| 喜 | xǐ | like; joy |  |
| 西 | xī | west |  |
| 息 | xī | breath; pause; cease |  |
| 下 | xià | down; below |  |
| 夏 | xià | summer |  |
| 现 | xiàn | present; appear |  |
| 先 | xiān | first; earlier |  |
| 想 | xiǎng | think; want |  |
| 校 | xiào | school |  |
| 笑 | xiào | smile; laugh |  |
| 小 | xiǎo | small | Local `small_xiao3.png`. Supabase `mandarin-assets/small_xiao.png`. |
| 鞋 | xié | shoe |  |
| 谢 | xiè | thank |  |
| 写 | xiě | write | Local `write_xie3.png`. Supabase `mandarin-assets/write_xie-v2.png`. |
| 心 | xīn | heart |  |
| 新 | xīn | new |  |
| 醒 | xǐng | wake up |  |
| 星 | xīng | star |  |
| 学 | xué | study; learn | Local `study_xue2.png`. Supabase `mandarin-assets/study_xue.png`. |
| 雪 | xuě | snow |  |
| 眼 | yǎn | eye |  |
| 羊 | yáng | sheep; goat |  |
| 样 | yàng | kind; manner |  |
| 要 | yào | want; need |  |
| 叶 | yè | leaf |  |
| 页 | yè | page |  |
| 也 | yě | also |  |
| 易 | yì | easy |  |
| 已 | yǐ | already |  |
| 以 | yǐ | by; with; in order to |  |
| 椅 | yǐ | chair |  |
| 一 | yī | one | Local `one_yi1.png`. Supabase `mandarin-assets/one_yi.png`. |
| 衣 | yī | clothes |  |
| 医 | yī | medicine; doctor |  |
| 因 | yīn | cause; because |  |
| 影 | yǐng | shadow; film |  |
| 应 | yīng | should; ought to |  |
| 用 | yòng | use |  |
| 游 | yóu | roam; move around |  |
| 右 | yòu | right |  |
| 友 | yǒu | friend |  |
| 有 | yǒu | to have |  |
| 鱼 | yú | fish |  |
| 雨 | yǔ | rain |  |
| 元 | yuán | yuan |  |
| 院 | yuàn | courtyard; institute |  |
| 月 | yuè | moon; month | Local `mem_moon1.png`. Supabase `mandarin-assets/mem_moon1.png`. |
| 云 | yún | cloud |  |
| 再 | zài | again |  |
| 在 | zài | to be at | Local `to-be-at_zai4.png`. Supabase `mandarin-assets/to-be-at_zai.png`. |
| 早 | zǎo | early; morning |  |
| 怎 | zěn | how |  |
| 站 | zhàn | stand |  |
| 找 | zhǎo | look for; find |  |
| 着 | zhe | ongoing-state particle |  |
| 这 | zhè | this | Local `this_zhe4.png`. Supabase `mandarin-assets/this_zhe.png`. |
| 真 | zhēn | really; true |  |
| 正 | zhèng | just; currently; correct |  |
| 纸 | zhǐ | paper |  |
| 知 | zhī | know |  |
| 只 | zhī | measure word for animals |  |
| 中 | zhōng | middle |  |
| 周 | zhōu | week |  |
| 住 | zhù | live; reside |  |
| 桌 | zhuō | table |  |
| 字 | zì | character; word |  |
| 子 | zǐ | child |  |
| 走 | zǒu | walk; leave |  |
| 最 | zuì | most |  |
| 昨 | zuó | yesterday |  |
| 作 | zuò | work; make |  |
| 坐 | zuò | sit | Local `sit_zuo4.png`. Supabase `mandarin-assets/sit_zuo.png`. |
| 做 | zuò | do; make |  |
| 左 | zuǒ | left |  |

### Expressions (4)

| Headword | Pinyin | English | Existing artwork outside the bucket |
| --- | --- | --- | --- |
| 旅游 | lǚyóu | to travel; travel / tourism |  |
| 休息 | xiūxi | to rest; take a break |  |
| 游客 | yóukè | tourist; visitor |  |
| 游泳 | yóuyǒng | to swim |  |

### Sentences (16)

| Headword | Pinyin | English | Existing artwork outside the bucket |
| --- | --- | --- | --- |
| 明天会下雨。 | míngtiān huì xiàyǔ | It will probably rain tomorrow. |  |
| 明天我要去图书馆。 | míngtiān wǒ yào qù túshūguǎn | Tomorrow I am going to the library. |  |
| 你能看见吗？ | nǐ néng kànjiàn ma | Can you see it? |  |
| 你要去吗？ | nǐ yào qù ma | Do you want to go? |  |
| 你要小心。 | nǐ yào xiǎoxīn | You need to be careful. |  |
| 她会开车。 | tā huì kāichē | She can drive. |  |
| 我不会游泳。 | wǒ bú huì yóuyǒng | I can’t swim. |  |
| 我不能吃这个。 | wǒ bù néng chī zhège | I can’t eat this. |  |
| 我跟你去 | wǒ gēn nǐ qù | I’ll go with you. |  |
| 我跟朋友吃饭 | wǒ gēn péngyou chī fàn | I eat with a friend. |  |
| 我跟她说话 | wǒ gēn tā shuōhuà | I speak with her. |  |
| 我会说中文。 | wǒ huì shuō Zhōngwén | I can speak Chinese. |  |
| 我会游泳，但是今天不能游泳。 | wǒ huì yóuyǒng, dànshì jīntiān bù néng yóuyǒng | I know how to swim, but today I can’t swim. |  |
| 我今天能去。 | wǒ jīntiān néng qù | I can go today. |  |
| 我要吃饭。 | wǒ yào chī fàn | I want to eat. |  |
| 我要一本书。 | wǒ yào yì běn shū | I want a book. |  |
