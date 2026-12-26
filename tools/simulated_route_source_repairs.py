"""Narrow repairs of an explicitly identified virtual source topology defect.
Never writes or modifies the held source manifest. No heuristic deletion.
"""
import hashlib,json
MARMOTTE_GLANDON_ID='beta-marmotte-glandon'
MARMOTTE_GLANDON_REVISION='marmotte-glandon-cuines-spur-v2'
MARMOTTE_GLANDON_MAP_SHA256='5d60d2d37f911e7e1848ce9adf0ec207020ac6c62c5fe3a32aa9728302ba7167'
A=[19694.7,-33809.205]
B=[19776.9,-33930.105]
def repair_simulated_source(route):
    if route.get('id')!=MARMOTTE_GLANDON_ID:return route
    parts=route['mapParts']
    digest=hashlib.sha256(json.dumps(parts,ensure_ascii=False,separators=(',',':')).encode('utf-8')).hexdigest()
    if digest!=MARMOTTE_GLANDON_MAP_SHA256:raise ValueError('Marmotte source fingerprint changed; re-audit before applying exact spur correction')
    if len(parts)!=1012 or parts[294][-1]!=A or parts[295]!=[A,B] or parts[296]!=[B,A] or parts[297][0]!=A:
        raise ValueError('Marmotte exact reversed spur or junction mismatch')
    return {**route,'mapParts':parts[:295]+parts[297:],'geometryRevision':MARMOTTE_GLANDON_REVISION}
