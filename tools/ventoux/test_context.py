import hashlib
import gzip
import json
import tempfile
import unittest
import zipfile
from pathlib import Path

import numpy as np

from compile_context import compile_context
from download_context import tile_names, tile_url, source_bounds
from extract_roadside import barrier_kind


class ContextTests(unittest.TestCase):
    def test_synthetic_hgt_round_trip(self):
        # Synthetic data is confined to this temporary test.
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)
            source=p/"source.json"
            source.write_text(json.dumps({"origin":[874512,6338521],
                "edges":[{"points":[[0,0],[100,100]]}]}),encoding="utf-8")
            tile=p/"N44E005.hgt.zip"
            with zipfile.ZipFile(tile,"w") as archive:
                archive.writestr("N44E005.hgt",np.full((1201,1201),500,dtype=">i2").tobytes())
            output=p/"context"
            meta=compile_context(source,[tile],output,buffer_m=1000)
            data=(output/"terrain.u16").read_bytes()
            self.assertEqual(len(data),meta["width"]*meta["height"]*2)
            self.assertEqual(hashlib.sha256(data).hexdigest(),meta["sha256"])
            self.assertEqual(meta["sourceFiles"][0]["arcSeconds"],3)
            self.assertEqual(meta["localOffsetMeters"],0)
            self.assertTrue(np.all(np.frombuffer(data,dtype="<u2")==5000))
            with self.assertRaisesRegex(ValueError,"Output exists"):
                compile_context(source,[tile],output,buffer_m=1000)

    def test_aws_gzip_and_coverage_gate(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp);source=p/'source.json'
            source.write_text(json.dumps({'origin':[874512,6338521],
                'edges':[{'points':[[0,0],[100,100]]}]}),encoding='utf-8')
            tile=p/'N44E005.hgt.gz'
            with gzip.open(tile,'wb') as f:f.write(np.full((1201,1201),500,dtype='>i2').tobytes())
            result=compile_context(source,[tile],p/'complete',buffer_m=1000,require_full=True)
            self.assertIn('Mapzen',result['source'])
            self.assertEqual(result['validFraction'],1)
            self.assertEqual(tile_url('N44E005'),'https://elevation-tiles-prod.s3.amazonaws.com/skadi/N44/N44E005.hgt.gz')
            names=tile_names(source_bounds(json.loads(source.read_text()),35000))
            self.assertIn('N44E005',names)
            with self.assertRaisesRegex(ValueError,'Incomplete context'):
                compile_context(source,[tile],p/'partial',buffer_m=35000,require_full=True)
            self.assertFalse((p/'partial').exists())

    def test_barrier_types(self):
        self.assertEqual(barrier_kind({"barrier":"guard_rail"}),"guard_rail")
        self.assertEqual(barrier_kind({"retaining_wall":"yes"}),"retaining_wall")
        self.assertIsNone(barrier_kind({"barrier":"gate"}))


if __name__=="__main__":
    unittest.main()
