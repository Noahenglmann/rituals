"""Word lists and clues shared by the generators.

Sources (all free to republish):
- wordfreq (Apache-2.0 code, CC BY-SA 4.0 data) for how common a word is.
- Princeton WordNet 3.0 (WordNet licence, see LICENSE-WORDNET) for clue text.
- tools/seed_clues.json: hand-written clues from the original Nook crosswords.
"""
import json
import os
import re

import nltk

nltk.data.path.insert(0, os.environ.get("NLTK_DATA", "/tmp/nltk"))
from nltk.corpus import wordnet as wn  # noqa: E402
from wordfreq import top_n_list, zipf_frequency  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SEED = {}

# Words kept out of every puzzle: slurs, crude words, and words that read badly on a family device.
BLOCK = set(
    """
    anal anus arse ass bitch boob boobs butt cock coon crap cunt damn dick dildo dyke fag fart fuck gay
    gook hell homo horny jap jizz kike nazi negro nigga penis piss porn prick pussy queer rape raped
    rapes semen sex sexy shit slut spic tit tits turd twat vagina whore wank kill dead death drug drugs
    booze rapist slave nude nudes naked thong lesbo bimbo pimp pimps gun guns bomb bombs
    """.split()
)

BAD_DEF = re.compile(
    r"masturbat|sexual|penis|vagin|genital|testic|breast|buttock|feces|faeces|excrement|urine|slang for|"
    r"vulgar|obscen|offensive|derogatory|ethnic|racial|roman numeral|cardinal number|abbreviation|letter of the",
    re.I,
)

_ALPHA = re.compile(r"^[a-z]+$")


def common(n=60000):
    """Lower-case alphabetic words, most common first."""
    return [w for w in top_n_list("en", n) if _ALPHA.match(w) and w not in BLOCK]


def is_lemma(w):
    """True when the word is a WordNet base form (not a plural or a past tense) and not only a name."""
    syns = wn.synsets(w)
    if not syns:
        return False
    for s in syns:
        for l in s.lemmas():
            if l.name() == w:
                return True
    return False


def inflected(w):
    """Plurals, past tenses and -ing forms of a shorter word."""
    for end, base in (("s", ""), ("es", ""), ("ed", ""), ("ed", "e"), ("ing", ""), ("ing", "e"), ("ies", "y")):
        if w.endswith(end) and len(w) - len(end) >= 2:
            b = w[: -len(end)] + base
            if b != w and wn.synsets(b) and zipf(b) >= zipf(w) - 0.5:
                return True
    return False


def zipf(w):
    return zipf_frequency(w, "en")


def _clean(defn):
    defn = re.sub(r"\s*\([^)]*\)", "", defn).strip()
    defn = defn.split(";")[0].strip()
    return defn[:1].upper() + defn[1:]


def clue(w):
    """A short clue for a word, or None when no good one exists."""
    up = w.upper()
    if up in SEED:
        return SEED[up]
    stem = w[:4] if len(w) > 4 else w
    best = None
    syns = wn.synsets(w)[:6]

    def weight(s):
        return sum(l.count() for l in s.lemmas() if l.name() == w)

    syns = sorted(enumerate(syns), key=lambda t: (-weight(t[1]), t[0]))
    for _, s in syns:
        names = [l.name() for l in s.lemmas()]
        if w not in names:
            continue
        if any(n[:1].isupper() for n in names if n.lower() == w):
            continue
        d = _clean(s.definition())
        if not d or len(d) > 56 or len(d) < 4:
            continue
        if BAD_DEF.search(d) or weight(s) == 0 and zipf(w) < 4.0:
            continue
        if re.search(r"\b" + re.escape(stem), d.lower()):
            continue
        # Prefer a one-word synonym clue when the definition is long, like a newspaper mini.
        syn = [n.replace("_", " ") for n in names if n != w and "_" not in n and n.islower() and stem not in n]
        if len(d) > 40 and syn:
            d = syn[0][:1].upper() + syn[0][1:]
        best = d
        break
    return best
