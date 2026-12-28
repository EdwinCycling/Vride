import hashlib
import json
import struct
import tempfile
import unittest
from pathlib import Path
from pack_canopy import pack_canopy,pack_peak


class CanopyPackingTest(unittest.TestCase):
    def test_record(self):
        raw=pack_peak([499,499,44.7,14])
        word,high=struct.unpack('<IB',raw)
        self.assertEqual((word&0x3ffff,(word>>18)&511,(word>>27)|(high<<5)),(249999,447,140))
        with self.assertRaises(ValueError):pack_peak([500,0,3,2.4])

    def test_index_and_hash(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);source=root/'source.json';output=root/'packed';output.mkdir()
            source.write_text(json.dumps({'schema':'vride.ventoux.canopy.v1','sampleMeters':2,
                'tiles':[{'id':'0885_6342','peaks':[[1,2,7.3,4.1]]}]}))
            index=pack_canopy(source,output)
            raw=(output/'canopy/0885_6342.u40').read_bytes()
            self.assertEqual(index['tiles'][0]['sha256'],hashlib.sha256(raw).hexdigest())
            self.assertEqual(len(raw),5)
