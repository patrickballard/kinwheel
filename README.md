# Kinwheel

![A family drawn as a wheel, with one person in the middle and their ancestors in rings around them](docs/kinwheel.png)

Your whole family in one wheel. Press play and it fills up through the years until it gets to you.
Drop in a family tree file (.ged) from Ancestry, MyHeritage or most other programs, or type a few names.
There's a timeline, a map and some numbers too.
It is one web page. No account, no server, no cost.

## Use it

https://patrickballard.github.io/kinwheel/

It opens on Ada Lovelace's family. Press "Make yours" to use your own.

## Do it with your own AI agent

```sh
git clone https://github.com/patrickballard/kinwheel kinwheel
cd kinwheel
claude "build my family tree with me"
```

Codex works too: `codex "build my family tree with me"`. The agent reads [AGENTS.md](AGENTS.md), asks you a few questions and builds the page on your computer. If Claude stops with a safety message, switch it to another model and carry on.

You can also stay in the page. "Find more family" writes a request for whichever AI you use. Paste the answer back, see what fits, and choose what goes in. It asks for a link with every find. New people stay dashed in the wheel until you confirm them.

## What stays private

The page sends nothing anywhere. Your family is kept in your own browser, and in the files you save yourself.

To check, open the page and press "Make yours". When it says it works with your wifi off, turn your wifi off and open your file. Everything still works. The page also tells your browser to refuse every connection to anywhere else: that is the `Content-Security-Policy` line near the top of `index.html`.

A copy saved for sharing leaves out living people's names, dates, places and portraits, and everybody's notes. Look through its photos, captions and places yourself, because they can still show or mention somebody.

An AI is different: it sees whatever you give it. The request leaves out living people's dates and places unless you tick a box. With an agent, your family goes in `my-family/`, a folder git ignores, so it stays out of your commits.

## How it is made

Plain JavaScript, SVG and CSS. `node build.mjs` joins the files in `src/` into one `index.html`. There are no packages to install. The data is one JSON file, described in [docs/format.md](docs/format.md).

```sh
node build.mjs                          # the page with the example family
node build.mjs my-family/family.json    # a page with yours, from a .json or a .ged
node --test "tests/*.test.mjs"          # the tests
```

Needs Node 22 or newer.

## Credits and licence

Where the example family, pictures, map and fonts come from is in [CREDITS.md](CREDITS.md). The code is under the [MIT licence](LICENSE).
