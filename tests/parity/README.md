# The app/plugin parity check

The app and the plugin should say the same things: the same labels, hovers, buttons, notes, and loading and error
lines. This check reads the text in both and fails when a phrase is in one but not the other.

```
node tests/parity/parity.js --plugin ../XIVFleetCompanion          # check (the plugin repository checked out beside this one)
node tests/parity/parity.js --plugin ../XIVFleetCompanion --all    # also list every accepted difference
```

It runs on every pull request, in both repositories: in this one's Tests (job "parity", against the plugin's `v2`) and in
the plugin's PR Build (against the app's `v2`).

## What it reads

- The app: the text a player sees in `renderer/*.jsx`. That is string literals, JSX text, and the `title`, `placeholder`,
  `aria-label` and `alt` attributes.
- The plugin: the string literals in `XIVFleetCompanion/Windows/*.cs`. The ImGui id after `##` is cut off.
- What is skipped: class names, styles, log lines, and text only measured for a width.
- Each string is cut into phrases at its `${…}` / `{…}` parts. A phrase is two words or more, or a single word ending
  in "..." or "…".
- A phrase counts as found when the other side has it anywhere. The other side's whole source counts, not only its
  windows, so text built in a shared file also counts.
- The app writes some headings in capitals with CSS, so an all-capitals phrase matches the same words in any case.

## When it fails

- **"Text in one but not the other"**: make the two the same. If the difference is forced, add it to `allowlist.json`
  with why.
  - Forced means the medium needs it, or the feature is one-sided by design. Examples: Save buttons, "the app" vs
    "the plugin", an in-game-only setup page.
- **"On the allowlist but no longer found"**: the difference was fixed. Take it off the list.

`--write` adds every new difference to the list as `"why": "new"` and drops entries no longer found. After running
it, replace each "new" with the real reason, or fix the text instead.

## The allowlist

- `appFiles` / `pluginFiles`: whole files only one side has, such as the app's Setup Help and setup wizard, or the
  plugin's own Settings and Check window.
- `phrases`: one phrase each, with `why`. The kinds of why:
  - `medium: …`: the medium forces it.
  - `app only: …` / `plugin only: …`: one side has it by design.
  - `backlog: …`: a known difference not decided yet. The first run listed every difference already there as backlog.
    Each comes off the list as it is fixed (the check then says so), or is re-labelled when it is decided that it stays.

## What it can't see

It compares text only. It does not compare:

- layout, order, colours, or which line a thing sits on;
- number and date formats;
- whether a hover is on the same element.

A phrase used on several pages counts as found if the other side uses it on any page. Those differences still need a
look by eye.
