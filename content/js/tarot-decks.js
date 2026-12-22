/* The story behind each tarot deck, for "About this deck". The pictures come from the deck pack; the words live here.
   short: the line on the Decks page. story: paragraphs. facts: [label, value]. look: cards worth finding, [card id, why].
   noBack: the deck's own back is only a plain colour, so the app's back is used. */
window.TarotDecks = {
  'rider-waite-smith': {
    story: ['Arthur Edward Waite planned it, Pamela Colman Smith painted it, and the London publisher William Rider brought it out in December 1909. Smith made around eighty pictures in a matter of months and called it “a big job for very little cash”.',
      'Her idea of giving every number card its own little scene changed tarot for good. Most decks made since, including several here, follow her pictures. For a long time it was sold under the publisher’s and Waite’s names alone. Hers is the one people now make sure to add.'],
    facts: [['Made', '1909, London'], ['Painted by', 'Pamela Colman Smith'], ['Planned by', 'A. E. Waite'], ['Good for', 'Learning, and almost any reading']],
    look: [['swords-03', 'Borrowed from the Sola Busca deck, four hundred years older'], ['pentacles-08', 'Smith’s curly signature is in the corner of her cards'], ['major-00', 'The little white dog, trying to warn him or cheer him on']] },
  'visconti-sforza': {
    story: ['These were made by hand for Francesco Sforza, Duke of Milan, and Bianca Maria Visconti, whose marriage joined two great families. The painter was most likely Bonifacio Bembo. Tarot was a card game then, and nobody is known to have told fortunes with it for another three hundred years.',
      'Each card is painted over gold leaf pressed with tiny patterns. The cards are now shared between the Morgan Library in New York, the Accademia Carrara in Bergamo and a private family. The Devil and the Tower have never been found, so they’re missing here too.'],
    facts: [['Made', 'About 1450, Milan'], ['Painted by', 'Probably Bonifacio Bembo'], ['Kept in', 'New York and Bergamo'], ['Good for', 'Slow, quiet readings']],
    look: [['major-17', 'The Star is a lady in a blue gown, simply holding one up'], ['major-14', 'Temperance wears the same starry dress'], ['major-13', 'Death carries a bow instead of a scythe']] },
  'sola-busca': {
    story: ['This is the oldest tarot to survive with all seventy-eight cards. It was engraved in northern Italy and coloured by hand around 1491, and it’s named after the noble family who owned it for generations. It now belongs to the Pinacoteca di Brera in Milan.',
      'The big cards aren’t the usual ones. They show warriors and figures from ancient Rome, so here they’re matched by number only. The number cards were the first ever to have people and scenes on them. Photographs of them were in the British Museum a couple of years before Pamela Colman Smith painted her own deck.'],
    facts: [['Made', 'About 1491, northern Italy'], ['Made by', 'Unknown for certain'], ['Kept in', 'Pinacoteca di Brera, Milan'], ['Good for', 'When you want to be surprised']],
    look: [['swords-03', 'The pierced heart that Smith borrowed in 1909'], ['swords-10', 'She reused this bent, burdened figure for her Ten of Wands'], ['major-00', 'A piper with a crow on his arm, in place of the Fool']] },
  'marseille-cbd': {
    story: ['Nicolas Conver was a card maker in Marseille, and his woodblocks from 1760 became the best-loved version of the French tarot. Yoav Ben-Dov, who read and taught tarot in Israel, redrew the old lines and colours cleanly so that people could read with them again. CBD stands for Conver Ben-Dov.',
      'He shared his cards freely, which is why they can be here. The number cards show only cups, coins, swords and wands in patterns, so readers look at how many there are, and at how the shapes lean and grow.'],
    facts: [['Made', '1760, Marseille'], ['First made by', 'Nicolas Conver'], ['Redrawn by', 'Yoav Ben-Dov'], ['Good for', 'Reading by eye and instinct']],
    look: [['major-13', 'The card with no name. People avoided writing it'], ['major-16', 'La Maison Dieu, “the House of God”, not the Tower'], ['major-20', 'An angel with a trumpet, and three people waking up']] },
  'marseille-lequart': {
    story: ['Lequart was a Paris card maker in the second half of the 1800s. The deck follows a style named after the town of Besançon, in eastern France.',
      'In that style the Popess and the Pope are swapped for the Roman gods Juno and Jupiter. The usual explanation is that it kept the Church out of a card game. Everything else is close to the Marseille cards, in softer, dustier colours.'],
    facts: [['Made', '1890s, Paris'], ['Made by', 'Lequart'], ['Style', 'Tarot de Besançon'], ['Good for', 'An old-fashioned, warm reading']],
    look: [['major-02', 'Juno and her peacocks, in place of the High Priestess'], ['major-05', 'Jupiter riding an eagle, in place of the Hierophant'], ['major-00', 'The maker’s name runs down the side']] },
  vieville: {
    story: ['Jacques Viéville was cutting cards in Paris around 1650, at the same time as Jean Noblet. Only one copy of his deck is known, and it’s kept at the French national library.',
      'The first half looks familiar. Then it goes its own way: the later cards have pictures found in hardly any other deck. Some of the figures face the wrong way too, probably because he copied them onto the block without flipping them first.'],
    facts: [['Made', 'About 1650, Paris'], ['Made by', 'Jacques Viéville'], ['Kept in', 'Bibliothèque nationale de France'], ['Good for', 'Seeing the big cards fresh']],
    look: [['major-16', 'No tower at all: someone under a tree in a hailstorm'], ['major-17', 'The Star is an astronomer at work'], ['major-18', 'The Moon shines on a woman spinning thread'], ['major-19', 'The Sun has a child on horseback, as Smith’s would in 1909']] },
  'woodcut-colour': {
    story: ['Jean Noblet’s deck, printed in Paris around 1650, is the oldest Tarot de Marseille that survives. A single copy is kept at the French national library, and five of its number cards are lost.',
      'An artist who goes by SONDLecT traced it line by line from the scans and matched the colours to the old inks: vermilion, ochre and a steel-grey wash. The five lost cards were filled in from Jacques Viéville’s deck, cut in the same city in the same years.'],
    facts: [['First made', 'About 1650, Paris'], ['First made by', 'Jean Noblet'], ['Redrawn by', 'SONDLecT'], ['Good for', 'Bold, plain answers']],
    look: [['major-16', 'Fire bursts from the top of the tower. The sky drops coloured dots'], ['major-21', 'The dancer in the World wears a little cape'], ['major-15', 'The small red ovals on some cards are the library’s own stamps']] },
  'woodcut-ink': {
    story: ['These are the same tracings of Jean Noblet’s 1650 deck, before any colour. It’s close to what the paper looked like as it came off the woodblock, waiting for someone to add the paint through stencils.',
      'Without colour you notice other things: which way people look, what they’re holding, how much empty space is around them. The starry pattern on the back is based on Noblet’s own.'],
    facts: [['First made', 'About 1650, Paris'], ['First made by', 'Jean Noblet'], ['Redrawn by', 'SONDLecT'], ['Good for', 'Quiet evenings and journaling']],
    look: [['major-09', 'The Hermit and his lamp'], ['major-13', 'Death, all bones and ink'], ['major-17', 'The Star, pouring out her jugs']] },
  'oswald-wirth': {
    short: 'Just the twenty-two major cards, drawn by an occultist with a Hebrew letter on each. Lovely for big questions.',
    story: ['Oswald Wirth was a Swiss occultist living in Paris. In 1889, guided by his friend and teacher Stanislas de Guaita, he redrew the old Marseille pictures and added the secret meanings he believed were hidden in them. Only 350 copies were made.',
      'He drew only the twenty-two major cards. In the corners you’ll find a number and a Hebrew letter, because he and his friends linked each card to a letter of that alphabet.'],
    facts: [['Made', '1889, Paris'], ['Drawn by', 'Oswald Wirth'], ['Kept in', 'Bibliothèque nationale de France'], ['Good for', 'Big questions, few cards']],
    look: [['major-01', 'The Magician has the first letter, aleph'], ['major-07', 'One dark sphinx and one light one pull the Chariot'], ['major-00', 'The Fool, with a lynx at his leg']] },
  etteilla: {
    story: ['Jean-Baptiste Alliette, who turned his name backwards to get “Etteilla”, is remembered as the first professional tarot reader. Around 1789 he published the first deck made for telling fortunes instead of playing a game. He believed tarot was a lost book from ancient Egypt, which was a popular idea in Paris at the time.',
      'This is a later printing from about 1880 to 1890. The order and the pictures are his own, so the cards here are matched to the usual names as closely as they can be. The words at the top are for a card that’s upright, and the words at the bottom for one that’s reversed.'],
    facts: [['First made', 'About 1789, Paris'], ['This printing', 'About 1880 to 1890'], ['Kept in', 'Bibliothèque nationale de France'], ['Good for', 'Old-style fortune telling']],
    look: [['major-13', 'Mortality one way up, and Nothingness the other'], ['major-01', 'The Magician’s card is called Illness here'], ['major-19', 'The Sun is called Enlightenment']] },
  'tarot-nouveau': {
    story: ['This one was never meant for fortune telling. It’s for the French game of tarot, a trick-taking game that people all over France still play. The design started with the Wüst family of card makers in Frankfurt around 1865, and this copy was printed in Paris by Grimaud in 1898.',
      'The big cards are little scenes of everyday life, with town at one end and country at the other. They have nothing to do with the usual names, so here they’re matched by number. Hearts are Cups, clubs are Wands, spades are Swords and diamonds are Pentacles.'],
    facts: [['Made', '1898, Paris'], ['Printed by', 'Grimaud'], ['Kept in', 'Bibliothèque nationale de France'], ['Good for', 'Light, playful questions']],
    look: [['major-00', 'The Fool is a musician with a lute'], ['major-21', 'The highest card in the game: soldiers on parade'], ['major-01', 'The lowest one, yet players fight to keep it']] },
  soimoi: {
    story: ['Mike Koz made this deck with an AI image model and shared it with the world. The scenes follow the 1909 cards, moved into a dreamlike East Asian world of lanterns, bamboo and warm red robes.',
      'It’s a modern deck with no long history, just a strong mood. Dark teal and ember orange run through all seventy-eight cards, and they look lovely laid out side by side.'],
    facts: [['Made by', 'Mike Koz, with AI'], ['Based on', 'The 1909 Rider-Waite-Smith scenes'], ['Shared', 'Free for anyone, with credit'], ['Good for', 'Night-time readings']],
    look: [['major-18', 'The Moon carries a lantern and a fox mask'], ['major-17', 'Paper birds around the Star'], ['major-00', 'The Fool steps out over a glowing city']] },
  'golden-hour': {
    story: ['These paintings come from Zuujis, who makes art with AI and gives it away for people to use in games. Every picture is square, and there are no names or numbers on the cards.',
      'The scenes follow Pamela Colman Smith’s closely, so they’re easy to recognise if you know her deck. The light is what’s different: low, warm and golden, like the last hour before sunset.'],
    facts: [['Made by', 'Zuujis, with AI'], ['Based on', 'The 1909 Rider-Waite-Smith scenes'], ['Shared', 'Free for anyone'], ['Good for', 'Comforting, gentle readings']],
    look: [['major-06', 'Two trees behind the Lovers, one with fruit and one with fire'], ['major-18', 'A dog and a wolf, both singing at the Moon'], ['major-00', 'The Fool, bathed in evening sun']] },
  aquatic: {
    story: ['Andreas Schröter painted this deck in watercolour, starting from Pamela Colman Smith’s drawings and letting the water in. Rivers, pools and reflections turn up on card after card.',
      'He never sold it as a printed deck. He put it online for anyone to enjoy instead, and people have been reading with it on their screens for years.'],
    facts: [['Painted by', 'Andreas Schröter'], ['Based on', 'The 1909 Rider-Waite-Smith scenes'], ['Painted in', 'Watercolour'], ['Good for', 'Feelings, dreams and love']],
    look: [['major-07', 'The Chariot’s sphinxes, mirrored in the water'], ['major-17', 'Rings spreading out from the Star’s jug'], ['major-12', 'Light pouring down around the Hanged Man']] },
  pictogram: {
    short: 'Tarot as American road signs, by someone who loved the open highway. Modern and funny.',
    noBack: true,
    story: ['It looks like a set of road signs because it is one. Andrew McNutt made it in 2016 as a love letter to the American highway, using the official road colours and lettering. He wanted the cards to feel like slightly magical exit signs.',
      'The names come from two famous decks, Rider-Waite-Smith and Aleister Crowley’s Thoth, and he made up many of the court cards himself. He printed a single test copy, decided it wasn’t quite right, and in 2018 gave the whole thing away for free.'],
    facts: [['Made', '2016, United States'], ['Designed by', 'Andrew McNutt'], ['Inspired by', 'Highway signs'], ['Good for', 'Quick answers with a smile']],
    look: [['major-07', 'The Chariot is a car, of course'], ['major-10', 'The Wheel of Fortune is a tyre'], ['major-14', 'Temperance: no cocktails'], ['major-21', 'A slip by the artist: the World is labelled “The Sun”']] },
  pixel: {
    story: ['A maker who goes by muuchan0279 drew this for their own tarot app. The pictures aren’t painted at all: a small program places every pixel.',
      'The scenes are the 1909 ones, shrunk to the size of an old video game. It’s surprising how much feeling fits into so few squares.'],
    facts: [['Made by', 'muuchan0279'], ['Based on', 'The 1909 Rider-Waite-Smith scenes'], ['Shared', 'Free for anyone'], ['Good for', 'Playful days']],
    look: [['major-18', 'There’s even a tiny crayfish climbing out of the pool'], ['major-00', 'The Fool and the dog, one step from game over'], ['cups-01', 'The Ace of Cups looks like treasure from a chest']] },
};
