import os, tempfile, unittest
import oli_companion as c

ROWS = [[1700000000001 + i, 500 + i, -1, 3, 5, 1, 2500, 4000, 1] for i in range(3)] + [[1700000000999, 9, -1, 0, 0, 0, 0, 0, 4]]

class T(unittest.TestCase):
    def test_events_skip_manual_and_malformed(self):
        ev = c.to_events("Year 4", ROWS + [[1, 2]])
        self.assertEqual(len(ev), 3)
        self.assertEqual(ev[0], {"deck": "Year 4", "reviewId": 1700000000001, "cardId": 500, "ease": 3, "interval": 5, "timeMs": 4000, "type": 1})
    def test_batch_id_stable(self):
        ev = c.to_events("Year 4", ROWS)
        self.assertEqual(c.batch_id("Year 4", ev), c.batch_id("Year 4", ev))
    def test_sync_advances_cursor_only_on_success(self):
        sent = []
        def post(url, payload, headers):
            sent.append((payload, headers)); return {"accepted": len(payload["events"]), "duplicates": 0}
        st = {"deviceToken": "oli_x", "decks": ["Year 4"]}
        r = c.sync(st, post, lambda a, **k: ["Year 4", "Year 4::S1", "Other"] if a == "deckNames" else (ROWS if k["startID"] == 0 else []))
        self.assertEqual(r["accepted"], 6); self.assertEqual(st["cursors"]["Year 4::S1"], 1700000000003); self.assertNotIn("Other", st["cursors"])
        self.assertEqual(sent[0][1]["Authorization"], "Bearer oli_x")
        self.assertEqual(c.sync(st, post, lambda a, **k: ["Year 4"] if a == "deckNames" else [])["accepted"], 0)
        st2 = {"deviceToken": "t", "decks": ["Year 4"]}
        def boom(*a): raise RuntimeError("down")
        with self.assertRaises(RuntimeError): c.sync(st2, boom, lambda a, **k: ["Year 4"] if a == "deckNames" else ROWS)
        self.assertNotIn("Year 4", st2.get("cursors", {}))
    def test_requires_link_and_deck(self):
        with self.assertRaises(RuntimeError): c.sync({}, None, None)
        with self.assertRaises(RuntimeError): c.sync({"deviceToken": "t"}, None, None)
    def test_state_roundtrip(self):
        p = os.path.join(tempfile.mkdtemp(), "s", "oli.json")
        c.save_state({"a": 1}, p); self.assertEqual(c.load_state(p), {"a": 1}); self.assertEqual(c.load_state(p + "x"), {})

unittest.main() if __name__ == "__main__" else None
