# Data sources and licenses

Record each game's metadata and rules source, its license or permission basis,
attribution requirements, and the date it was checked.

<<<<<<< HEAD
There are currently no catalog records or rules documents in this repository.
Do not treat an empty source table as permission to import third-party content.
For catalog entries, record the primary source for factual fields and avoid
copying descriptions, images, or rule text unless the source license permits it.
=======
**General basis (applies to every row below):**

- Every game in this batch is a **traditional / public-domain game**. Game
  rules as such (mechanics, procedures) are not copyrightable; what we must
  not copy is *copyrighted expression* of rules (commercial rulebooks, boxed
  manual text).
- All rule documents in `data/rules/` are **written by the team in our own
  wording**, using the cited article as factual reference. Wikipedia text is
  CC BY-SA 4.0 — if we paraphrase wording beyond plain facts from it, the
  rule document must link the source and keep the share-alike spirit.
- On **2026-11-01** every rule document was reconciled directly against its
  cited Wikipedia article. Where the product deliberately keeps a house rule
  (or the source has several variants), the document labels it as a product
  convention ("quy ước của sản phẩm") instead of presenting it as the
  source's rule.
- `games.csv` metadata (player counts, durations, difficulty) are facts.
>>>>>>> 3e3c540a83fbac87d868c812f8ce052905e1c51b

| Game | Material | Source | License / permission | Attribution / restrictions |
|------|----------|--------|----------------------|----------------------------|
| Tiến Lên | Metadata; team-written rules doc (rules/ti-len.md) | https://en.wikipedia.org/wiki/Ti%E1%BA%BFn_l%C3%AAn | Traditional Vietnamese card game (public domain); article CC BY-SA 4.0 | Cite source when reusing wording; no commercial rulebook text |
| Phỏm (Tá Lả) | Metadata; team-written rules doc (rules/phom.md) | https://vi.wikipedia.org/wiki/Ph%E1%BB%8Fm | Traditional Vietnamese card game (public domain); article CC BY-SA 4.0 | Cite source when reusing wording; no commercial rulebook text |
| Xì Dách | Metadata; team-written rules doc (rules/xi-dach.md) | https://vi.wikipedia.org/wiki/X%C3%AC_d%C3%A1ch | Traditional Vietnamese card game (public domain); article CC BY-SA 4.0 | Cite source when reusing wording; no commercial rulebook text |
| Cờ Tướng | Metadata; team-written rules doc (rules/co-tuong.md) | https://en.wikipedia.org/wiki/Xiangqi | Ancient game (public domain); article CC BY-SA 4.0 | Cite source; official federation rules texts, if consulted, must not be copied verbatim |
| Cờ Vua | Metadata; team-written rules doc (rules/co-vua.md) | https://en.wikipedia.org/wiki/Chess | Ancient game (public domain); article CC BY-SA 4.0 | **FIDE Laws of Chess are copyrighted** — write our own summary only; no verbatim FIDE text |
| Cờ Caro (Gomoku) | Metadata; team-written rules doc (rules/co-caro.md) | https://en.wikipedia.org/wiki/Gomoku | Traditional paper-and-pencil game (public domain); article CC BY-SA 4.0 | Cite source when reusing wording; no commercial rulebook text |
| Cờ Cá Ngựa | Metadata; team-written rules doc (rules/co-ca-ngua.md) | https://en.wikipedia.org/wiki/Ludo_(board_game) | Traditional game (public domain); article CC BY-SA 4.0 | Cite source; do not copy any branded Ludo product rules |
| Domino Chặn | Metadata; team-written rules doc (rules/domino.md) | https://en.wikipedia.org/wiki/Dominoes | Traditional game (public domain); article CC BY-SA 4.0 | Cite source when reusing wording; no commercial rulebook text |
| Cờ Dam | Metadata; team-written rules doc (rules/co-dam.md) | https://en.wikipedia.org/wiki/Draughts | Traditional game (public domain); article CC BY-SA 4.0 | Cite source; federation tournament rules must not be copied verbatim |
| Backgammon | Metadata; team-written rules doc (planned) | https://en.wikipedia.org/wiki/Backgammon | Ancient game (public domain); article CC BY-SA 4.0 | Cite source when reusing wording; no commercial rulebook text |
| Crazy Eights | Metadata; team-written rules doc (planned) | https://en.wikipedia.org/wiki/Crazy_Eights | Traditional card game (public domain); article CC BY-SA 4.0 | Cite source; do not copy UNO (Mattel) rule text — UNO is referenced as fact only |
| Mau-Mau | Metadata; team-written rules doc (planned) | https://en.wikipedia.org/wiki/Mau-Mau_(card_game) | Traditional German card game (public domain); article CC BY-SA 4.0 | Cite source when reusing wording; no commercial rulebook text |
| Yacht | Metadata; team-written rules doc (rules/yacht.md) | https://en.wikipedia.org/wiki/Yacht_(dice_game) | Public-domain dice game (predecessor of Yahtzee); article CC BY-SA 4.0 | Rule doc uses the name *Yacht*; **Yahtzee is a Hasbro trademark** — fact references only |
| Đánh Tàu | Metadata; team-written rules doc (planned) | https://en.wikipedia.org/wiki/Battleship_(game) | Traditional pencil-and-paper game (public domain); article CC BY-SA 4.0 | Do not copy the Milton Bradley/Hasbro commercial product rules; folk paper version only |

Checked on: 2026-10-31 (all source URLs verified reachable, HTTP 200).
Article contents reconciled against rule documents: 2026-11-01.

Do not add commercial rulebooks or other copyrighted rules text unless the
project has permission to use and redistribute it. When a new game is added
to `games.csv`, add its row here in the same pull request.
