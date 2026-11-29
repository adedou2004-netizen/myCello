# Startup behavior

At launch, the app uses the learner's spaced-repetition schedule to choose the opening screen.

- **One or more words due for review today:** Open the [Review landing screen](review.md) so the learner can see what is due and tap **Start Review**.
- **Zero words due for review today:** Open the [Lessons screen](lessons.md) with **My Lessons** selected. This covers first-time use with an empty review queue and any later launch with zero words due, including when the learner already has saved words or lessons.

A returning learner will typically open in Review when their regular practice leaves words due. The same due-count rule applies at every launch.

## Acceptance criteria

- [ ] A first launch with an empty review queue opens My Lessons.
- [ ] A returning learner with saved words and zero words due opens My Lessons.
- [ ] A launch with words due opens the Review landing screen and waits for the learner to tap **Start Review**.
