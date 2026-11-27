import unittest
from datetime import datetime
from pipeline.prepare import normalize,aggregate
class PrepareTests(unittest.TestCase):
 def row(self,quantity=2,price=1.25):return ('1','SKU','Item',quantity,datetime(2011,1,2),price,None,'UK')
 def test_exact_pence(self):self.assertEqual(normalize(self.row())[1],250)
 def test_negative_adjustment_preserved(self):self.assertEqual(normalize(self.row(-1))[1:],(-125,-1))
 def test_line_rounding(self):self.assertEqual(normalize(self.row(3,0.125))[1],38)
 def test_bad_rows_quarantined(self):
  facts,q=aggregate([self.row(),self.row(0),self.row(2,0)]);self.assertEqual(q['accepted_lines'],1);self.assertEqual(q['rejected_lines'],2)
 def test_aggregation_preserves_totals(self):
  facts,q=aggregate([self.row(),self.row()]);self.assertEqual(len(facts),1);self.assertEqual(facts[0]['amount_pence'],500);self.assertEqual(facts[0]['lines'],2)
 def test_empty_input_rejected(self):
  with self.assertRaises(ValueError):aggregate([])
if __name__=='__main__':unittest.main()
