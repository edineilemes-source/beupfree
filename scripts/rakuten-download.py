#!/usr/bin/env python3
"""Download approved Netshoes full feed, no interactive SSH authentication."""
import argparse
import datetime
import fcntl
import getpass
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile
import shutil

HOST="aftp.linksynergy.com"
USER="rkp_4787117"
FILE="43984_4787117_mp.txt.gz"
ROOT=Path("/workspaces/uppulse-rakuten-inbox")
PRIVATE=Path("/workspaces/uppulse-rakuten-private")
SECRET="RAKUTEN_SFTP_PASSWORD"
MAX_GZIP=1024**3
MAX_RAW=4*1024**3

def private_dir(path):
    path.mkdir(mode=0o700,exist_ok=True)
    s=path.lstat()
    if not stat.S_ISDIR(s.st_mode) or s.st_uid!=os.getuid() or s.st_mode&0o077:
        raise RuntimeError("PRIVATE_DIRECTORY_REQUIRED")

def read_password():
    value=os.environ.get(SECRET)
    if value is None:
        private_dir(PRIVATE)
        p=PRIVATE/"sftp-password"
        if not p.exists():
            raise RuntimeError("CREDENTIAL_NOT_CONFIGURED")
        fd=os.open(p,os.O_RDONLY|os.O_NOFOLLOW)
        with os.fdopen(fd,"r",encoding="utf-8") as f:
            s=os.fstat(f.fileno())
            if not stat.S_ISREG(s.st_mode) or s.st_uid!=os.getuid() or s.st_mode&0o077 or s.st_size>4096:
                raise RuntimeError("CREDENTIAL_PERMISSIONS")
            value=f.read()
    if not value or len(value)>1024 or any(c in value for c in "\n\r\0"):
        raise RuntimeError("CREDENTIAL_INVALID")
    return value

def configure():
    private_dir(PRIVATE)
    p=PRIVATE/"sftp-password"
    if not sys.stdin.isatty():
        raise RuntimeError("INTERACTIVE_TERMINAL_REQUIRED")
    value=getpass.getpass("Senha SFTP Rakuten (entrada oculta): ")
    if not value or len(value)>1024 or any(c in value for c in "\n\r\0"):
        raise RuntimeError("CREDENTIAL_INVALID")
    fd,tmp=tempfile.mkstemp(prefix=".credential-",dir=PRIVATE)
    try:
        with os.fdopen(fd,"w",encoding="utf-8") as f:
            f.write(value)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp,p)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)
    print(json.dumps({"status":"LOCAL_CREDENTIAL_CONFIGURED"}))

def verify(path):
    if not path.is_file() or not 0<path.stat().st_size<=MAX_GZIP:
        raise RuntimeError("COMPRESSED_SIZE_INVALID")
    digest=hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda:f.read(1024*1024),b""):
            digest.update(block)
    size=0
    with gzip.open(path,"rb") as f:
        header=f.readline(256*1024)
        if not header.startswith(b"HDR|43984|"):
            raise RuntimeError("FEED_HEADER_INVALID")
        size=len(header)
        while True:
            block=f.read(1024*1024)
            if not block:
                break
            size+=len(block)
            if size>MAX_RAW:
                raise RuntimeError("UNCOMPRESSED_SIZE_LIMIT")
    return digest.hexdigest()

def download():
    password=read_password()
    ROOT.mkdir(exist_ok=True)
    work=ROOT/"automatic"
    private_dir(work)
    lockfd=os.open(work/".download.lock",os.O_CREAT|os.O_RDWR|os.O_NOFOLLOW,0o600)
    with os.fdopen(lockfd,"w") as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:
            raise RuntimeError("DOWNLOAD_ALREADY_RUNNING")
        tmp=Path(tempfile.mkdtemp(prefix=".transfer-",dir=work))
        try:
            helper=tmp/"askpass"
            helper.write_text('#!/bin/sh\ncase "$1" in *[Pp]assword*) printf "%s\\n" "$RAKUTEN_SFTP_PASSWORD";; *) exit 1;; esac\n')
            helper.chmod(0o700)
            env={k:v for k,v in os.environ.items() if k in ("PATH","HOME","USER","LOGNAME","LANG","LC_ALL")}
            env.update({SECRET:password,"SSH_ASKPASS":str(helper),"SSH_ASKPASS_REQUIRE":"force","DISPLAY":":0"})
            # Explicit BatchMode=no allows askpass even with sftp -b.
            # No passwords in argv, output or batch command. Strict host-key verification.
            args=["sftp","-F","/dev/null","-oBatchMode=no","-oStrictHostKeyChecking=yes",
                  "-oNumberOfPasswordPrompts=1","-oPreferredAuthentications=password",
                  "-oPubkeyAuthentication=no","-oConnectTimeout=20","-oServerAliveInterval=30",
                  "-oServerAliveCountMax=3","-b","-",USER+"@"+HOST]
            proc=subprocess.run(args,input="get "+FILE+"\nbye\n",cwd=tmp,env=env,
                                text=True,capture_output=True,start_new_session=True,timeout=900)
            if proc.returncode:
                raise RuntimeError("SFTP_AUTH_OR_TRANSFER_FAILED")
            helper.unlink()
            feed=tmp/FILE
            digest=verify(feed)
            feed.chmod(0o600)
            destination=work/digest
            if destination.exists():
                private_dir(destination)
                if verify(destination/FILE)!=digest:
                    raise RuntimeError("EXISTING_SNAPSHOT_MISMATCH")
                status="UNCHANGED_DOWNLOAD"
            else:
                (tmp/"download.json").write_text(json.dumps({
                    "source":"rakuten","mid":"43984","sid":"4787117","sha256":digest,
                    "downloadedAt":datetime.datetime.now(datetime.timezone.utc).isoformat(),
                    "publicationAllowed":False
                })+"\n")
                (tmp/"download.json").chmod(0o600)
                tmp.rename(destination)
                status="DOWNLOADED"
            print(json.dumps({"status":status,"file":str(destination/FILE),"sha256":digest,
                              "publicationAllowed":False}))
        finally:
            if tmp.exists():
                shutil.rmtree(tmp)

if __name__=="__main__":
    try:
        parser=argparse.ArgumentParser()
        parser.add_argument("--configure-local",action="store_true")
        args=parser.parse_args()
        if args.configure_local:
            configure()
        else:
            download()
    except Exception as e:
        msg=str(e)
        print("RAKUTEN_DOWNLOAD_BLOCKED: "+(msg if re.fullmatch("[A-Z_]+",msg) else "LOCAL_EXECUTION_FAILED"),file=sys.stderr)
        sys.exit(1)
