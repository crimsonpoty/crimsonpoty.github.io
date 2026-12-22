#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
표시한 영역을 원본 이미지에 블러/모자이크/채움한다.
사본(marked)에 단색으로 칠한 영역을 찾아, 같은 위치를 원본(original)에 가린다.

사용:
  python -I blur_regions.py --original 원본.png --marked 사본.png --out 결과.png \
         [--mode blur|mosaic|fill] [--color "#FF00FF"] [--tol 60] [--strength 18] [--grow 4]

- mode:    blur(가우시안), mosaic(모자이크), fill(단색 채움). 기본 blur.
- color:   사본에서 가릴 영역을 칠한 색. 기본 마젠타 #FF00FF.
- tol:     색 허용 오차(0~441). 기본 60.
- strength:블러 반경 또는 모자이크 블록 크기(px). 기본 18.
- grow:    마스크를 바깥으로 넓힐 픽셀(안전 여유). 기본 4.
- fill-color: fill 모드의 채움색. 기본 검정.

원본과 사본은 같은 크기여야 한다(사본은 원본을 복사해 만든다).
의존성: Pillow, numpy.  없으면: pip install pillow numpy
"""
import argparse
import sys

def hex_to_rgb(s):
    s = s.strip().lstrip("#")
    return tuple(int(s[i:i+2], 16) for i in (0, 2, 4))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--original", required=True)
    ap.add_argument("--marked", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--mode", default="blur", choices=["blur", "mosaic", "fill"])
    ap.add_argument("--color", default="#FF00FF")
    ap.add_argument("--tol", type=float, default=60.0)
    ap.add_argument("--strength", type=int, default=18)
    ap.add_argument("--grow", type=int, default=4)
    ap.add_argument("--fill-color", default="#000000")
    args = ap.parse_args()

    try:
        import numpy as np
        from PIL import Image, ImageFilter
    except ImportError as e:
        print("의존성 없음: pip install pillow numpy  (%s)" % e, file=sys.stderr)
        sys.exit(2)

    orig = Image.open(args.original).convert("RGB")
    mark = Image.open(args.marked).convert("RGB")
    if orig.size != mark.size:
        print("크기 불일치: original=%s marked=%s. 사본은 원본을 복사해 만드세요."
              % (orig.size, mark.size), file=sys.stderr)
        sys.exit(3)

    target = np.array(hex_to_rgb(args.color), dtype=np.float32)
    ma = np.asarray(mark, dtype=np.float32)
    dist = np.sqrt(((ma - target) ** 2).sum(axis=2))
    mask = (dist <= args.tol)

    cnt = int(mask.sum())
    if cnt == 0:
        print("표시 영역을 못 찾음. color/tol 를 확인하세요(칠한 색과 --color 가 같아야 함).",
              file=sys.stderr)
        sys.exit(4)

    maskimg = Image.fromarray((mask * 255).astype("uint8"), mode="L")
    if args.grow > 0:
        k = args.grow * 2 + 1
        maskimg = maskimg.filter(ImageFilter.MaxFilter(k if k <= 9 else 9))
        for _ in range(max(0, (k - 9) // 2)):
            maskimg = maskimg.filter(ImageFilter.MaxFilter(9))

    if args.mode == "blur":
        covered = orig.filter(ImageFilter.GaussianBlur(radius=args.strength))
    elif args.mode == "mosaic":
        w, h = orig.size
        b = max(2, args.strength)
        small = orig.resize((max(1, w // b), max(1, h // b)), Image.BILINEAR)
        covered = small.resize((w, h), Image.NEAREST)
    else:  # fill
        covered = Image.new("RGB", orig.size, hex_to_rgb(args.fill_color))

    result = Image.composite(covered, orig, maskimg)
    result.save(args.out)

    bbox = maskimg.getbbox()
    print("완료: %s" % args.out)
    print("가린 픽셀 수: %d, 경계상자: %s, 모드: %s" % (cnt, bbox, args.mode))

if __name__ == "__main__":
    main()
