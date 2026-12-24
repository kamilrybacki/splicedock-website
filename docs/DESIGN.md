# Design

## The idea

Splicedock is a patchbay between agents and tools, so the page is built around one you can use. The gateway is
a cream faceplate, the only bright object in a dark room. Everything else is quiet so that it stays the thing
people remember.

## Colour, type and logo

All of it is the product's own, so that the site, the admin UI and the documentation read as one thing.

| | Token | In the admin UI | Use |
| --- | --- | --- | --- |
| Graphite | `--graphite-*` | background, borders | The room |
| Chalk | `--chalk*` | foreground, muted text | Everything you read |
| Ivory | `--ivory` | primary | The gateway, and the Install panel that gives you one |
| Cyan | `--go` | success | A call went through |
| Amber | `--hold` | warning | A call is waiting for a person |
| Coral | `--stop` | destructive | A call was stopped |
| Sheet | `--sheet*` | the light theme | The config file and the audit log |

`src/styles/tokens.css` names the variable behind every value, and `lab/check-page.mjs` compares them with the
running product. The documentation has the same theme, with two shades a little darker: cyan and faint grey.
Greys are neutral. The warmth comes from the ivory alone, and shades of it are only used on the faceplate.

The three signal colours are never decoration, and never the only sign: the word stands next to the lamp.

Type is Space Grotesk, 400 for text and 700 for names and headings, as in the product. Space Mono appears only
where the thing is literally code: commands, tool names, answers from the gateway. The cut corners and crossed
wires come from the Splicedock logo.

## The panel

- **One clock.** `src/sim/schedule.ts` turns a decision into a timetable. Cords, relay contacts, lamps and
  texts all ask it where the signal is, so they cannot drift apart.
- **The contacts are real.** Each check is a relay on the printed line. A stopped call leaves its contact
  open and the line dark behind it.
- **The log is paper.** One line for each entry the gateway would write, and none where it writes none.
- **Pins are the profile.** Pull one and the agent loses that tool.
- **It is a simulation and says so**, under the title and beside the panel. Nothing is sent anywhere.

On a phone the panel is a different device: agent and call are chosen on top, the signal runs down a strip,
and when a call waits, Approve and Reject take the place of the keys, within reach of a thumb.

With reduced motion the panel shows the result without the journey. Without JavaScript it shows a finished
example and a table of every agent and call.

## Rules that kept the page from looking generated

- No label above a heading, no section numbers, no arrows after links, no labels in capitals.
- No card grids. Things that are compared sit in a table, things that belong together share a surface.
- Nothing fades in on scroll. Things move when a visitor does something.
- No drawn or edited product screens. Screenshots come from the lab, recordings from the documentation.
- Headings say what is true for the reader, not what the section is called.

## What each pass changed

1. **Composition.** The panel as the one bright object, the order of the page, palette and type.
2. **Panel and small screens.** The signal got a visible front, a dot that crosses each contact. The log says
   when a call leaves no entry. A table shows every agent and call, also without JavaScript. Titles in plain
   words: "What the agent sees", "What the tool gets". The config file starts with the shorter part and folds
   the rest.
3. **Whole page.** Headings share columns with the figures below them. The hero stays in one column until two
   have room. The first question is open. Two fonts, two brand files and unused styles were removed. A browser
   test found that the log said the wrong thing after a rejection, and that was corrected.
4. **Brand.** Side by side with the admin UI, the ivory was paler, the greys warmer and the headings lighter than
   in the product. All three now have its values.
