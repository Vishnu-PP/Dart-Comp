"""Scoring geometry tests. Pure stdlib -- run with `python -m unittest`."""

import math
import unittest

from dartscore.geometry import (
    BoardSpec,
    DOUBLE,
    MISS,
    SINGLE,
    TRIPLE,
    Hit,
    score_point,
    sector_number,
)

SPEC = BoardSpec()


def at(n_mm_radius, deg_from_top_cw):
    """A point at a given radius (mm) and clockwise-from-top angle (deg)."""
    a = math.radians(deg_from_top_cw)
    return (n_mm_radius * math.sin(a), n_mm_radius * math.cos(a))


class SectorTests(unittest.TestCase):
    def test_cardinals(self):
        self.assertEqual(sector_number(0, SPEC), 20)     # top
        self.assertEqual(sector_number(90, SPEC), 6)     # right
        self.assertEqual(sector_number(180, SPEC), 3)    # bottom
        self.assertEqual(sector_number(-90, SPEC), 11)   # left
        self.assertEqual(sector_number(270, SPEC), 11)   # left, other wrap

    def test_neighbours_of_20(self):
        self.assertEqual(sector_number(18, SPEC), 1)     # right of 20
        self.assertEqual(sector_number(-18, SPEC), 5)    # left of 20

    def test_wedge_edges_round_into_the_right_number(self):
        self.assertEqual(sector_number(8.9, SPEC), 20)
        self.assertEqual(sector_number(9.1, SPEC), 1)


class RingTests(unittest.TestCase):
    def test_bulls(self):
        self.assertEqual(score_point(0, 0, SPEC), Hit(25, DOUBLE, 0, 0))
        self.assertEqual(score_point(*at(10, 0), spec=SPEC).n, 25)
        self.assertEqual(score_point(*at(10, 0), spec=SPEC).m, SINGLE)

    def test_single_double_triple_on_20(self):
        self.assertEqual(score_point(*at(60, 0), spec=SPEC), Hit(20, SINGLE, 60, 0))     # inner single
        self.assertEqual(score_point(*at(103, 0), spec=SPEC).m, TRIPLE)                  # triple ring
        self.assertEqual(score_point(*at(140, 0), spec=SPEC).m, SINGLE)                  # outer single
        self.assertEqual(score_point(*at(166, 0), spec=SPEC).m, DOUBLE)                  # double ring

    def test_triple_20_is_the_classic_T20(self):
        h = score_point(*at(103, 0), spec=SPEC)
        self.assertEqual((h.n, h.m, h.points), (20, TRIPLE, 60))

    def test_double_6_on_the_right(self):
        h = score_point(*at(166, 90), spec=SPEC)
        self.assertEqual((h.n, h.m, h.points), (6, DOUBLE, 12))

    def test_outside_the_board_is_a_miss(self):
        h = score_point(*at(200, 45), spec=SPEC)
        self.assertEqual((h.n, h.m), (0, MISS))

    def test_ring_boundaries(self):
        # Just inside / outside the triple ring flips the multiplier.
        self.assertEqual(score_point(*at(98.9, 0), spec=SPEC).m, SINGLE)
        self.assertEqual(score_point(*at(99.1, 0), spec=SPEC).m, TRIPLE)
        self.assertEqual(score_point(*at(107.1, 0), spec=SPEC).m, SINGLE)

    def test_every_number_present_once_around_the_ring(self):
        found = {score_point(*at(60, d), spec=SPEC).n for d in range(0, 360, 1)}
        self.assertEqual(found, set(range(1, 21)))


if __name__ == "__main__":
    unittest.main()
