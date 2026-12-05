"""Draw the storefront tile for the plugin market: a 180x180 PNG.

The marketplace refuses vector icons, so this renders the same idea as icon.svg
with Pillow: a rounded square in the plugin's accent colour carrying a quote
mark and a citation line.
"""
from PIL import Image, ImageDraw

SIZE = 180
SCALE = 4  # draw large, downscale for clean edges
S = SIZE * SCALE

image = Image.new("RGBA", (S, S), (0, 0, 0, 0))
draw = ImageDraw.Draw(image)

# rounded backing: soft slate with an amber band, readable on light and dark
radius = int(S * 0.22)
draw.rounded_rectangle((0, 0, S - 1, S - 1), radius=radius, fill=(38, 40, 46, 255))
draw.rounded_rectangle(
    (int(S * 0.10), int(S * 0.10), int(S * 0.90), int(S * 0.90)),
    radius=int(S * 0.16),
    fill=(48, 51, 58, 255),
)

# the quoted paragraph: three text bars, the middle one highlighted
bar_x0, bar_x1 = int(S * 0.22), int(S * 0.78)
bar_h = int(S * 0.055)
rows = [int(S * 0.30), int(S * 0.42), int(S * 0.54)]
for index, y in enumerate(rows):
    colour = (214, 216, 222, 255) if index != 1 else (32, 28, 12, 255)
    draw.rounded_rectangle((bar_x0, y, bar_x1, y + bar_h), radius=bar_h // 2, fill=colour)

# highlight behind the middle bar
draw.rounded_rectangle(
    (bar_x0 - int(S * 0.05), rows[1] - int(S * 0.02), bar_x1 + int(S * 0.03), rows[1] + bar_h + int(S * 0.02)),
    radius=int(S * 0.03),
    fill=(255, 203, 28, 235),
)

# a citation pill below, so the tile says "this quotes something"
pill = (int(S * 0.22), int(S * 0.66), int(S * 0.66), int(S * 0.76))
draw.rounded_rectangle(pill, radius=int(S * 0.05), fill=(24, 25, 29, 255))
draw.ellipse((pill[0] + int(S * 0.02), pill[1] + int(S * 0.025), pill[0] + int(S * 0.045), pill[1] + int(S * 0.065)), fill=(255, 203, 28, 255))
draw.rounded_rectangle(
    (pill[0] + int(S * 0.06), pill[1] + int(S * 0.038), pill[2] - int(S * 0.04), pill[1] + int(S * 0.058)),
    radius=int(S * 0.01),
    fill=(214, 216, 222, 200),
)

# the quote mark, top-left of the card
draw.text((int(S * 0.14), int(S * 0.12)), "\u201c", fill=(255, 203, 28, 255), font=None)

image = image.resize((SIZE, SIZE), Image.LANCZOS)
image.save("assets/icon-180.png")
print("wrote assets/icon-180.png", image.size)
