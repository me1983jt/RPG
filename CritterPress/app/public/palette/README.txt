Do not put color.pal in this folder or commit it.

color.pal comes from your own Fallout 2 copy (for example the GOG release).
It is not bundled with Critter Press.

In the app: open More → Import color.pal. The file is stored only on this device
(localStorage) and is used to quantize rendered frames to the Fallout 2 palette.

For the Python pipeline, set COLOR_PAL to the path of that same file:
  COLOR_PAL=/path/to/color.pal python3 pipeline/post3d.py ...
