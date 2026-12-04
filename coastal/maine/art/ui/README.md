# Original painted UI assets

Field Skills: `field-skills.rgba`, 828 x 564 physical pixels, 414 x 282 logical pixels, tightly packed RGBA8, row-major top-down, no header, exactly 1,867,968 bytes. Straight alpha. Runtime protects title and button rectangles; missing or malformed files fall back to procedural material.

Art direction: hand-painted weathered gunmetal, olive drab, oxidized rust, aged wood, ivory lettering; subdued highlights and realistic surface wear. Preserve logical geometry and touch controls. Avoid original Fallout artwork.

Export source artwork as RGBA PNG, then convert with Pillow `Image.open(path).convert('RGBA').tobytes()`. Do not resize without checking the intended logical dimensions.

Current status: optional loose-file loader connected to Field Skills. Actual artwork and Android data packaging remain pending. HUD trim and procedural Field Skills background passed earlier preflight and ARM64 builds; external asset integration requires new verification.
