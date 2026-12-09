# Game art is pixel art; the UI is not

Everything that pictures a game's world or Class Gauntlet's brand is pixel art: castles, characters, avatars, the answer symbols, lifeline icons, coins, shields, podiums, confetti, Game Mode thumbnails, the homepage gauntlet, the favicon and the share image. Everything a teacher or student operates or reads keeps the app's own style: buttons, panels, cards, text and fonts, timers, answer-block colours, the Peril! board and the BUZZ! button. There are no pixel fonts. A new Game Mode follows the same line.

All pixel art shares one style guide and palette, starting from Castles' (low resolution, whole-number scales only, no fractional scaling or rotation), and one pipeline: cosprite sprite sources built into sheets and shown by one Sprite component. Character motion is drawn frame by frame; things that travel move as pixel sprites; nothing animates when the viewer asks for reduced motion.

We chose this after rebuilding Castles in pixel art: it reads well from the back of a classroom, is cheap to extend sprite by sprite, and keeps the four Game Modes looking like one game, while the UI stays easy to read and to change.
