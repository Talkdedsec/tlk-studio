#!/usr/bin/env bash
# Yalnız GitHub'ın deneme makinelerinde: kendi üzerinde gerçek bir ssh sunucusu açar, içine örnek proje ve sahte Claude koyar.
set -eu
[ -n "${GITHUB_ENV:-}" ] || { echo "Bu betik yalnız GitHub Actions içindir"; exit 1; }
here=$(cd "$(dirname "$0")" && pwd); d=$(mktemp -d); chmod 755 "$d"; mkdir -p ~/.ssh; chmod 700 ~/.ssh
[ -f ~/.ssh/id_ed25519 ] || ssh-keygen -q -t ed25519 -N '' -f ~/.ssh/id_ed25519
ssh-keygen -q -t ed25519 -N '' -f "$d/host"; cp ~/.ssh/id_ed25519.pub "$d/izinli"; chmod 644 "$d/izinli"
printf '%s\n' 'Port 2222' 'ListenAddress 127.0.0.1' "HostKey $d/host" "AuthorizedKeysFile $d/izinli" 'StrictModes no' 'PasswordAuthentication no' "PidFile $d/pid" > "$d/ayar"
node=$(command -v node)
case "$(uname -s)" in
  MINGW*|MSYS*) mkdir -p /usr/local/bin; mjs=$(cygpath -m "$here/fake-claude.mjs"); printf '#!/bin/sh\nexec "%s" "%s" "$@"\n' "$node" "$mjs" > /usr/local/bin/claude; chmod +x /usr/local/bin/claude
    # Windows'un kendi ssh sunucusu; komutlar Git'in bash'iyle çalışır.
    A="$(cygpath -m "$d/izinli")" powershell -NoProfile -Command '$ErrorActionPreference="Stop"; New-Item -Force HKLM:\SOFTWARE\OpenSSH | Out-Null; Set-ItemProperty HKLM:\SOFTWARE\OpenSSH DefaultShell "C:\Program Files\Git\bin\bash.exe"; New-Item -Force -ItemType Directory C:\ProgramData\ssh | Out-Null; [IO.File]::WriteAllText("C:\ProgramData\ssh\sshd_config", "Port 2222`nListenAddress 127.0.0.1`nAuthorizedKeysFile $env:A`nStrictModes no`nPasswordAuthentication no`nSubsystem sftp sftp-server.exe`n"); Restart-Service sshd; (Get-Service sshd).Status' ;;
  *) echo 'UsePAM yes' >> "$d/ayar"; sudo mkdir -p /run/sshd 2>/dev/null || true; sudo mkdir -p /usr/local/bin; printf '#!/bin/sh\nexec "%s" "%s" "$@"\n' "$node" "$here/fake-claude.mjs" | sudo tee /usr/local/bin/claude > /dev/null; sudo chmod +x /usr/local/bin/claude; sudo /usr/sbin/sshd -f "$d/ayar" -E "$d/log" ;;
esac
p="$HOME/tlk uzak"; mkdir -p "$p/src"; printf 'ğüşiöç\n' > "$p/oku beni.txt"; echo 'export {}' > "$p/src/a.ts"
(cd "$p" && git init -q && git add . && git -c user.name=a -c user.email=a@a commit -qm ilk)
for _ in 1 2 3 4 5 6 7 8 9 10; do ssh-keyscan -T 3 -p 2222 127.0.0.1 2>/dev/null > "$d/bilinen" && [ -s "$d/bilinen" ] && break; sleep 1; done; cat "$d/bilinen" >> ~/.ssh/known_hosts
ssh -o BatchMode=yes -o ConnectTimeout=15 -p 2222 "$(whoami)@127.0.0.1" 'echo "sunucu hazır: $(uname -s), claude: $(command -v claude)"' || { sudo cat "$d/log" 2>/dev/null || cat "$d/log"; exit 1; }
echo "UZAK=ssh://$(whoami)@127.0.0.1:2222/~/tlk uzak" >> "$GITHUB_ENV"
