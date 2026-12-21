import unittest
import fitz
from rag import extract

class ExtractionTests(unittest.TestCase):
    def test_page_reference(self):
        with fitz.open() as doc:
            doc.new_page().insert_text((72,72),'Document evidence.')
            data=doc.tobytes()
        self.assertEqual(extract([('sample.pdf',data)])[0]['page'],1)
    def test_empty(self):
        with fitz.open() as doc:
            doc.new_page(); data=doc.tobytes()
        with self.assertRaises(ValueError): extract([('empty.pdf',data)])
