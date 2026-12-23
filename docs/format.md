# The family file

Kinwheel reads two kinds of file: the `.ged` file that family tree programs export, and its own `.json`.
This page is about the `.json`. It's for anyone who wants to write a family by hand, and for AI agents that write one for somebody.

Turn a file into a page that works offline:

```sh
node build.mjs my-family/family.json                       # makes my-family/family.html
node build.mjs my-family/tree.ged                          # the same, from a .ged file
node build.mjs my-family/tree.ged my-family/family.json    # turns a .ged into this kind of file
node build.mjs my-family/family.json my-family/tilda.html --middle "Tilda Marsh"
```

Keep your files in a folder called `my-family`. Git ignores it, so they stay out of your commits.
Nothing is sent anywhere. You can also open the `.json` in the page itself with **Make yours**.

## A small family that works

These people are made up. Save this as `my-family/family.json` and build it.

```json
{
  "format": "kinwheel/1",
  "title": "The Marsh family",
  "rootId": "tilda",
  "people": [
    {
      "id": "tilda", "given": "Tilda", "surname": "Marsh", "sex": "F",
      "birth": { "date": "14 June 1952", "place": "Whitby, England" },
      "parents": ["edwin", "rosa"],
      "events": [{ "type": "Job", "date": "from 1971 to 1990", "place": "Leeds, England", "text": "Clockmaker" }],
      "notes": "Collected barometers.",
      "photo": "tilda-portrait"
    },
    {
      "id": "edwin", "given": "Edwin", "surname": "Marsh", "sex": "M",
      "birth": { "date": "about 1920", "place": "Whitby, England" },
      "death": { "date": "3 March 1988", "place": "Leeds, England" },
      "parents": ["joseph", null],
      "partners": [{ "id": "rosa", "married": { "date": "1947", "place": "York, England" } }],
      "sources": ["register"]
    },
    {
      "id": "rosa", "given": "Rosa", "surname": "Bellini", "known": "Marsh", "sex": "F",
      "birth": { "date": "1924", "place": "Genoa, Italy" },
      "death": { "date": "2004" },
      "parents": [null, "pia"]
    },
    {
      "id": "joseph", "given": "Joseph", "surname": "Marsh", "sex": "M",
      "birth": { "date": "between 1888 and 1891" },
      "living": false,
      "unsure": true
    },
    {
      "id": "pia", "given": "Pia", "surname": "Conti", "sex": "F",
      "birth": { "date": "before 1902" },
      "living": false
    }
  ],
  "sources": [
    { "id": "register", "title": "Whitby parish register", "url": "https://example.org/register", "note": "Page 12" }
  ],
  "documents": [
    { "id": "tilda-portrait", "title": "Tilda in 1971", "file": "tilda.png", "people": ["tilda"], "date": "1971" }
  ]
}
```

The picture is optional. Put `tilda.png` in a folder called `pictures` next to the file and it goes into the page. Without it the page still builds.

## The whole file

| Field | What it is |
|---|---|
| `format` | Always `"kinwheel/1"`. |
| `title` | The family's name, shown at the top. |
| `rootId` | The `id` of the person in the middle of the wheel. Left out, Kinwheel picks somebody. |
| `people` | The list of people. The only part you must have. |
| `sources` | Where facts came from: `{ id, title, url, note }`. `url` must start with `http://` or `https://`. |
| `documents` | Photos and scans, described below. |
| `places` | Where places are: `{ "Whitby, England": { "name": "Whitby", "lat": 54.48, "lon": -0.61, "country": "England" } }`. The key is the place exactly as you wrote it. `build.mjs` fills in towns it knows. |

`fileId`, `savedAt` and `edited` are written by the page to keep track of changes. Leave them out.

## A person

Only `id` is needed. Leave out what you don't know. Never fill a gap with a guess that looks like a fact.

| Field | What it is |
|---|---|
| `id` | Any short text, different for everybody. It never changes and is never shown. Never put a year or a date in it, because ids are included in the request to an AI. |
| `given`, `surname` | First names, and the surname at birth. |
| `known` | A surname used later, for example after marrying. |
| `shown` | What to call them on the wheel when it isn't first names and surname, like `"Lord Marsh"`. |
| `title` | A rank or style, like `"6th Baronet"`. |
| `sex` | `"F"`, `"M"` or `""`. Only used for words like aunt and grandfather. |
| `birth`, `death` | `{ "date": "…", "place": "…" }`. Either part can be left out. |
| `living` | `false` when you know they have died but not when. `true` when they are living. Otherwise leave it out. |
| `parents` | `[first parent, second parent]` as ids, with `null` for one you don't know. The father goes first and the mother second. Two mothers or two fathers go in either order. |
| `partners` | `[{ "id": "…", "married": { "date": "…", "place": "…" } }]`. Write it on one of the two, not both. Leave out `married` if they weren't. Parents of the same child are joined without this. |
| `events` | `[{ "type", "date", "place", "text" }]`. The page knows `Job`, `Home`, `School`, `Census`, `Baptism`, `Burial`, `Military service`, `Emigration`, `Immigration`. Any other type works too. |
| `notes` | Anything else, in plain text. |
| `unsure` | `true` when you haven't proved this is the right person. They are drawn with a dashed edge. |
| `sources` | A list of source ids. |
| `status` | Written by the page: `import`, `found` or `checked`. Leave it out. |
| `photo` | The id of the document to use as their portrait. |

Children aren't listed on the parent. Each child names their parents, and that is enough.

## Dates

Dates are words, so they say only what you know.

| Write | For |
|---|---|
| `14 June 1952`, `June 1952`, `1952` | A date you know, or the part of it you know |
| `about 1920` | A good guess |
| `before 1911`, `after 1911` | One end only |
| `between 1888 and 1891` | Somewhere in between |
| `from 1971 to 1990`, `from 1971`, `until 1990` | Something that lasted, like a job |
| `11 February 1699/00` | Old dates when the year began in March |
| `893`, `AD 45` | Very early years |
| `about 1820 (Easter 1820)` | A date with the words it came from in brackets |

`14/06/1952` works and is read with the day first. Anything Kinwheel can't read, such as `45 BC` or a French republican date, is kept and shown as you wrote it but isn't placed on the timeline.

## Pictures

`{ "id", "title", "file" or "src", "people", "date", "caption", "text", "credit" }`

- `file` is the name of a JPG, PNG, GIF or WebP in the `pictures` folder next to your file. `build.mjs` puts it in the page.
- `src` is the picture itself as `data:image/…`. Web addresses are left out, because the page never asks the internet for anything.
- `people` lists the ids of everybody in it. Do fill it in: copies made for sharing leave out any picture that shows somebody who may be living, and any picture that doesn't say who is in it.
- `text` is what the document says, or a translation of it.
- `credit` is `{ "author", "licence", "licenceUrl", "page" }` for pictures that aren't yours.

## Living people

A file or page you build holds everything you put in it, including living people. Before you publish one, use **Save a copy to share** in the page.
That copy takes out the names, dates, places, portraits and sources of anybody who may be living.
All notes and the story are left out too, because a note about one person can mention another.
Look through the photos and captions yourself, because they can still show or mention somebody.
Somebody counts as living unless the file says they died, or their dates or their relatives' dates put their birth more than 110 years ago.

## For AI agents

- Write ids that mean something to you, like `edwin-marsh`, and check that every id in `parents`, `partners`, `photo` and `sources` exists.
- Put `"unsure": true` on anyone you found but couldn't prove, and give every fact you looked up a source with a link.
- Leave a gap as `null`. An empty place in the wheel is useful: it shows what's still to find.
- Run `node build.mjs my-family/family.json` and read what it prints. A line that starts with `Note:` is something to fix.
