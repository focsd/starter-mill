#!/usr/bin/env bash
# Builds the archive, writes dist/starter-mill.rb for it, then installs, tests and upgrades that formula.
# Needs brew and python3 with the "build" module (or set PYTHON). It removes its tap afterwards.
set -euo pipefail
cd "$(dirname "$0")/.."
export HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_CLEANUP=1 HOMEBREW_NO_ENV_HINTS=1
tap=local/millcheck
if brew tap | grep -qx "$tap"; then echo "Tap $tap already exists; remove it first." >&2; exit 1; fi

rm -rf dist
"${PYTHON:-python3}" -m build
archive=$(ls "$PWD"/dist/*.tar.gz)
version=$(sed -n 's/^version = "\(.*\)"/\1/p' pyproject.toml)
sha=$( (sha256sum "$archive" 2>/dev/null || shasum -a 256 "$archive") | cut -d' ' -f1)
sed -e "s|__VERSION__|$version|g" -e "s|__SHA256__|$sha|" packaging/starter-mill.rb > dist/starter-mill.rb

brew tap-new --no-git "$tap"
home=$(mktemp -d)
trap 'brew uninstall --formula "$tap/starter-mill" >/dev/null 2>&1 || true; brew untap "$tap" >/dev/null 2>&1 || true; rm -rf "$home"' EXIT
formula="$(brew --repository)/Library/Taps/local/homebrew-millcheck/Formula/starter-mill.rb"
# Only the URL differs from the release formula: it points at the local archive.
sed "s|^  url .*|  url \"file://$archive\"|" dist/starter-mill.rb > "$formula"
# Older Homebrew versions have no "trust" command.
brew trust "$tap" 2>/dev/null || true

brew install "$tap/starter-mill"
brew test "$tap/starter-mill"
brew style "$tap"

# A hook installed before an upgrade must still work after it.
starter="$(brew --prefix)/bin/starter-mill"
"$starter" install --yes --home "$home"
sed 's|^  license|  revision 1\
  license|' "$formula" > "$formula.new" && mv "$formula.new" "$formula"
brew upgrade "$tap/starter-mill"
brew cleanup starter-mill
"$starter" doctor --home "$home"
"$starter" uninstall --yes --home "$home"
echo "Formula test passed."
