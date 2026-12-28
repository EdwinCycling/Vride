"""Extract only IGN GeoTIFFs and sidecar metadata, without overwriting differences."""
import argparse, hashlib, re, shutil, zipfile
from pathlib import Path, PurePosixPath

NAME=re.compile(r'LHD_FXX_\d{4}_\d{4}_MNT_(?:O_)?0M50_LAMB93_IGN69\.(tif|json)$')

def unpack(archives,destination):
    dest=Path(destination);dest.mkdir(parents=True,exist_ok=True)
    written=duplicates=0
    for archive in archives:
        with zipfile.ZipFile(archive) as z:
            for entry in z.infolist():
                if entry.is_dir(): continue
                name=PurePosixPath(entry.filename).name
                if not NAME.fullmatch(name): raise ValueError('Unexpected archive entry: '+entry.filename)
                target=dest/name
                if target.exists():
                    with z.open(entry) as a,target.open('rb') as b:
                        if hashlib.file_digest(a,'sha256').digest()!=hashlib.file_digest(b,'sha256').digest():
                            raise ValueError('Conflicting file: '+name)
                    duplicates+=1;continue
                with z.open(entry) as a,target.open('xb') as b: shutil.copyfileobj(a,b)
                written+=1
    return {'written':written,'identical':duplicates,'tiles':len(list(dest.glob('*.tif')))}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--destination',required=True);p.add_argument('archives',nargs='+')
    a=p.parse_args();print(unpack(a.archives,a.destination))
