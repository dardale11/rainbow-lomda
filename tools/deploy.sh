#!/bin/sh
# Publish app/ to the gh-pages branch (GitHub Pages serves it).
set -e
cd "$(dirname "$0")/.."
git subtree split --prefix app -b gh-pages-tmp
git push -f origin gh-pages-tmp:gh-pages
git branch -D gh-pages-tmp
gh api -X POST repos/dardale11/rainbow-lomda/pages/builds >/dev/null
echo "https://dardale11.github.io/rainbow-lomda/"
