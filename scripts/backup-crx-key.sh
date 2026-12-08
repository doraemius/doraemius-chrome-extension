#!/bin/sh
# Back up the CRX signing key from the macOS Keychain to a file, ENCRYPTED with a passphrase you type.
# The plaintext key is never written to disk: Keychain → base64 decode → openssl (AES-256, PBKDF2 600k) → file.
# Usage (in a terminal; it asks for Touch ID, then the passphrase twice, then once more to verify):
#   sh scripts/backup-crx-key.sh /Volumes/DockerHost/backups/doraemius
# Restore:  openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in cws-signing-key.der.enc | openssl pkey -inform DER
set -eu
dest="${1:?destination folder}"
expected="6cdbe8b0b585d19edb1679abe3dfca3f4cb7eff5f9db8141960677679c82c65f"
mkdir -p "$dest"
out="$dest/cws-signing-key.der.enc"
[ -e "$out" ] && { echo "exists, not overwriting: $out"; exit 1; }
echo "1) Touch ID for the Keychain, then choose a passphrase (store it in your password manager):"
security find-generic-password -a doraemius -s doraemius-cws-signing-key -w | base64 -d \
  | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -out "$out"
echo "2) Verify: type the passphrase again (decrypts in memory and checks the public-key fingerprint):"
fp=$(openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in "$out" | openssl pkey -inform DER -pubout -outform DER | shasum -a 256 | cut -d' ' -f1)
if [ "$fp" = "$expected" ]; then echo "OK: $out decrypts to the signing key (fingerprint $fp)"; else echo "MISMATCH ($fp); delete $out and retry"; exit 1; fi
