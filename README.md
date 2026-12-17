# World's Worst Alarm Clock: Wake the Cat

[![Make.fun](https://make.fun/badge/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3.svg)](https://make.fun/bounty/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3?utm_source=github&utm_medium=readme&utm_campaign=u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3)
[![Rank](https://make.fun/badge/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3/Jhoni1098/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3/rank.svg)](https://make.fun/bounty/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3?utm_source=github&utm_medium=readme&utm_campaign=u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3)
[![Reward](https://make.fun/badge/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3/Jhoni1098/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3/reward.svg)](https://make.fun/bounty/u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3?utm_source=github&utm_medium=readme&utm_campaign=u-kiencx-world-s-worst-alarm-clock-wake-the-cat-9ad66ac3)

Draws one caption-free funny picture in pure code: an exhausted little alarm clock, bells clanging, sweat flying, kept upright only by a coffee drip, blasting a megaphone at an impossibly sleepy orange cat who is sprawled on a cushion wearing earmuffs and a starry sleep mask, tongue out, one paw draped over the last clock that tried. The sun is already well up in the window. No text anywhere in the image; the PNG is rendered with a hand-written rasteriser and encoder using only the Node standard library.

## Run

```sh
node main.ts
```

This writes the entry to `/output/entry.png`. For local testing, set `OUTPUT_PATH` to another file:

```sh
OUTPUT_PATH=/tmp/entry.png node main.ts
```

Node 22.18 or later, standard library only, no network.
