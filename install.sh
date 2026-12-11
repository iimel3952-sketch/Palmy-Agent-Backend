#!/bin/sh
# Install the palmy command into PREFIX/bin (default: ~/.local). Original script.
set -eu
cd "$(dirname "$0")"
PREFIX="${1:-$HOME/.local}"
[ -f build/Palmy/cli.js ] || { echo "Run ./configure && npm install && make first."; exit 1; }
mkdir -p "$PREFIX/bin" "$PREFIX/lib/palmylang"
cp -R build Parser Palmy Lib Misc Programs Doc Grammar package.json "$PREFIX/lib/palmylang/"
cat > "$PREFIX/bin/palmy" <<EOF
#!/bin/sh
exec node "$PREFIX/lib/palmylang/Programs/palmy.js" "\$@"
EOF
chmod +x "$PREFIX/bin/palmy"
echo "Installed palmy to $PREFIX/bin/palmy"
echo "Make sure $PREFIX/bin is on your PATH."
