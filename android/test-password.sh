#!/usr/bin/env bash
set -eu
# Disposable loopback-only SSH server on the hosted Linux test runner.
work=$(mktemp -d)
account=wacisftptest
sudo useradd --create-home "$account"
trap 'if test -f "$work/pid"; then sudo kill "$(cat "$work/pid")" || true; fi; sudo userdel -r "$account"; sudo rm -rf "$work"' EXIT
export TEST_SFTP_SECRET="$(openssl rand -hex 24)"
printf '%s:%s\n' "$account" "$TEST_SFTP_SECRET" | sudo chpasswd
ssh-keygen -q -N '' -t rsa -b 3072 -f "$work/host"
export TEST_HOST_PIN=$(ssh-keygen -lf "$work/host.pub" | cut -d" " -f2)
cat > "$work/config" <<CONFIG
ListenAddress 127.0.0.1
Port 22824
HostKey $work/host
PidFile $work/pid
PasswordAuthentication yes
PubkeyAuthentication no
UsePAM no
AllowUsers $account
Subsystem sftp internal-sftp
CONFIG
sudo mkdir -p /run/sshd
sudo /usr/sbin/sshd -f "$work/config"
adb reverse tcp:22824 tcp:22824
python3 android/check-ui.py
