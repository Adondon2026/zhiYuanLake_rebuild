"""Check packed water pages in a clean checkout, without Blender or intermediates."""
from pathlib import Path
import unittest
import numpy as np
from PIL import Image

class WaterMaps(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        root = Path(__file__).resolve().parents[1] / 'assets/lake'
        cls.tiles = [np.asarray(Image.open(root / f'water{i}.png')) for i in range(2)]

    def sample(self, x, z):
        col = int((x + 417) * 1024 / 600)
        row = int((z + 150) * 512 / 300)
        page = int(col >= 512)
        sky, sun, coverage, distance = self.tiles[page][row, col - 1 - 510 * page] / 255.
        return sky, sun, coverage, (distance - .25) * 16

    def test_two_guard_columns(self):
        a, b = self.tiles
        self.assertEqual(a.shape, (512, 512, 4))
        self.assertEqual(b.shape, a.shape)
        np.testing.assert_array_equal(a[:, -2:], b[:, :2])

    def test_bridge_openings_are_water(self):
        for x, z in [(-179, 8), (-17, 44), (12, 33)]:
            sky, sun, coverage, distance = self.sample(x, z)
            self.assertGreater(coverage, .95)
            self.assertGreater(distance, 4.)
            self.assertLess(sun, .2)
            self.assertLess(sky, .65)

    def test_lawn_and_shore(self):
        self.assertLess(self.sample(110, 80)[2], .01)
        self.assertGreater(self.sample(-115, 5)[3], 11.)
        near, middle, lake = [self.sample(-61, z)[3] for z in (72, 68, 61)]
        self.assertLess(near, 2.)
        self.assertTrue(near < middle < lake)

if __name__ == '__main__':
    unittest.main()
