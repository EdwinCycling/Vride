"""Offline-only tests. Synthetic rasters never enter the study or public build."""
import json, tempfile, unittest
from pathlib import Path
import numpy as np
import rasterio
from rasterio.transform import from_origin
from import_lidar import tile_plan, rounded_road, compile_study
from compile_preview import preview_source

class LidarImportTest(unittest.TestCase):
    def setUp(self):
        self.source={'schema':'vride.ventoux.study.v1','projection':'EPSG:2154',
          'origin':[882500,6344500],'edges':[{'id':'test','from':'a','to':'b',
          'points':[[0,0],[100,10],[200,0]],'lengthMeters':201}]}
    def test_plan_and_curve(self):
        plan=tile_plan(self.source,0)
        self.assertEqual(len(plan),1);self.assertEqual(plan[0]['id'],'0882_6345')
        p=rounded_road(self.source['edges'][0]['points'])
        np.testing.assert_equal(p[0],[0,0]);np.testing.assert_equal(p[-1],[200,0])
        self.assertGreater(len(p),3)
    def test_missing_tiles_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(ValueError,'missing IGN'):
                compile_study(self.source,tmp,Path(tmp)/'out',0,10)
            self.assertFalse((Path(tmp)/'out').exists())
    def test_selective_planning(self):
        self.source['itineraries']={'first':['test'],'reverse':['-test']}
        self.assertEqual(tile_plan(self.source,0,['first']),tile_plan(self.source,0,['reverse']))
        with self.assertRaisesRegex(ValueError,'Unknown itineraries'):
            tile_plan(self.source,0,['missing'])
    def test_real_format_import_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder=Path(tmp);tile=folder/tile_plan(self.source,0)[0]['filename']
            with rasterio.open(tile,'w',driver='GTiff',width=2000,height=2000,count=1,dtype='float32',
                  crs='EPSG:2154',transform=from_origin(881999.75,6345000.25,.5,.5),nodata=-9999) as ds:
                ds.write(np.full((2000,2000),912.5,dtype='float32'),1)
            out=folder/'out';compile_study(self.source,folder,out,0,10)
            result=json.loads((out/'compiled.json').read_text(encoding='utf-8'))
            self.assertEqual(result['schema'],'vride.ventoux.compiled.v1')
            self.assertEqual(result['edges'][0]['elevationProfile'][0][1],912.5)
            self.assertEqual((out/'tiles'/'0882_6345.u16').stat().st_size,101*101*2)
            self.assertEqual(len(result['terrain']['tiles'][0]['sourceSha256']),64)
            with self.assertRaisesRegex(ValueError,'already exists'):
                compile_study(self.source,folder,out,0,10)
    def test_nodata_cannot_be_promoted(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder=Path(tmp);tile=folder/tile_plan(self.source,0)[0]['filename']
            with rasterio.open(tile,'w',driver='GTiff',width=2000,height=2000,count=1,dtype='float32',
                  crs='EPSG:2154',transform=from_origin(881999.75,6345000.25,.5,.5),nodata=-9999) as ds:
                ds.write(np.full((2000,2000),-9999,dtype='float32'),1)
            with self.assertRaisesRegex(ValueError,'No valid terrain'):
                compile_study(self.source,folder,folder/'out',0,10)
            self.assertFalse((folder/'out').exists())
    def test_partial_preview_stays_inside_available_tiles(self):
        source={**self.source,'nodes':{'a':{'point':[-100,0]},'b':{'point':[1500,0]}},
          'itineraries':{},'edges':[{'id':'test','from':'a','to':'b','points':[[-100,0],[1500,0]],
          'lengthMeters':1600,'allowedDirections':{'forward':True,'reverse':True}}]}
        with tempfile.TemporaryDirectory() as tmp:
            folder=Path(tmp);plan=tile_plan(source,0)
            (folder/plan[0]['filename']).write_bytes(b'placeholder')
            partial=preview_source(source,folder)
            self.assertEqual(len(partial['edges']),1)
            self.assertEqual(len(partial['previewRoutes']),2)
            self.assertLess(partial['edges'][0]['lengthMeters'],1600)
            self.assertTrue(all(t['id']==plan[0]['id'] for t in tile_plan(partial,0)))
if __name__=='__main__':unittest.main()
