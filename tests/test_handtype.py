"""Hand labels for the web trainer, checked against hands worked out by hand."""

from pokerlab.handtype import draws, label, made, outs, preflop_group


def B(s):
    return [s[i : i + 2] for i in range(0, len(s), 2)]


def test_preflop_groups():
    assert preflop_group("AhAd") == "PP"
    assert preflop_group("TsTc") == "PP"
    assert preflop_group("9s9c") == "pp"
    assert preflop_group("KdQh") == "BW"
    assert preflop_group("AsTd") == "BW"
    assert preflop_group("As5s") == "As"
    assert preflop_group("8h7h") == "SC"
    assert preflop_group("9h7h") == "SC"
    assert preflop_group("Ts9s") == "SC"
    assert preflop_group("9h6h") == "X"
    assert preflop_group("8h7c") == "X"
    assert preflop_group("7c2d") == "X"


def test_pairs_count_only_what_the_hole_cards_add():
    assert made("AhKd", B("Kc7s2h")) == ("tp", 14)
    assert made("Ah7c", B("Kd7s2h")) == ("mp", 0)
    assert made("Ah2c", B("Kd7s2h")) == ("bp", 0)
    assert made("QsQd", B("9c7s2h")) == ("op", 0)
    assert made("6c6d", B("Kd7s2h")) == ("mpp", 0)
    assert made("3c3d", B("Kd7s5h")) == ("up", 0)
    assert made("Ac9d", B("5c5hJd")) == ("hc", 0)  # the pair of fives is the board's
    assert made("KdQd", B("Kc5c5h")) == ("tp", 12)  # top pair on a paired board, not two pair


def test_strong_hands():
    assert made("Kh7c", B("Kd7s2h")) == ("2p", 0)
    assert made("7c7d", B("Kd7s2h")) == ("set", 0)
    assert made("Ah9c", B("9d9s4h")) == ("trips", 0)
    assert made("Th9h", B("8c7d6s")) == ("st", 0)
    assert made("Ah3h", B("Kh7h2h")) == ("fl", 0)
    assert made("7c7d", B("7h7sKd")) == ("quads", 0)
    assert made("2c3d", B("AhKhQhJhTh")) == ("board", 0)  # plays the board's royal flush


def test_draws():
    assert draws("AhKh", B("QhJh2c")) == ["nfd", "gs"]
    assert draws("8h7h", B("9c6d2s")) == ["oe"]
    assert draws("9h7c", B("Js8d2s")) == ["gs"]          # needs a ten
    assert draws("5h4c", B("Ah3d9s")) == ["gs"]          # the wheel: needs a two
    assert draws("KhQc", B("JhTd2h")) == ["oe"]          # an ace or a nine
    assert draws("Qd2d", B("Ad7d3c")) == ["fd"]
    assert draws("Kd2d", B("Ad7d3c")) == ["nfd"]          # with the ace on the board, the king is the nut
    assert draws("Ad2d", B("Kd7d3c")) == ["nfd"]          # A-2-3 needs a four and a five: no straight draw
    assert draws("AhKh", B("QhJh2cTd")) == ["nfd"]       # a straight already, still a flush draw
    assert draws("AhKh", B("QhJh2c3d4s")) == []          # no draws on the river


def test_outs():
    o = dict(outs("AhKh", B("QhJh2c")))
    assert o["sf"] == ["Th"]
    assert len(o["fl"]) == 8
    assert sorted(o["st"]) == ["Tc", "Td", "Ts"]
    assert len(o["tp"]) == 6                              # the other three aces and kings
    assert sum(len(v) for v in o.values()) == 18
    assert {k: sorted(v) for k, v in outs("3c3d", B("Kd7s5h"))} == {"set": ["3h", "3s"]}
    assert outs("AhKh", B("QhJh2c3d4s")) == []


def test_label():
    assert label("AhAd", []) == ["PP", "", 0, "", []]
    g, code, kick, dr, o = label("AhKh", B("QhJh2c"))
    assert (g, code, kick, dr) == ("D", "hc", 0, "nfd+gs")
    assert o[0] == ["sf", "Th"]
    assert label("Kh7c", B("Kd7s2h"))[0] == "S"
    assert label("AhKd", B("Kc7s2h"))[:3] == ["T", "tp", 14]
    assert label("Ah7c", B("Kd7s2h"))[0] == "M"
    assert label("9c8c", B("AdKs2h"))[0] == "A"
