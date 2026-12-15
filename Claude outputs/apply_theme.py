#!/usr/bin/env python3
"""Apply the After Hours theme across the SonicSandbox site. Run from repo root."""
import re, subprocess, sys

files = subprocess.check_output(['git', 'ls-files', '*.html', 'style.css', 'daw-ui.css'], text=True).split()

HEX = {
    # core surfaces / text
    '#0a0b0d': '#101511', '#13151a': '#161d18', '#1a1d24': '#1e2720', '#21252f': '#26302a',
    '#0f1117': '#0c100d', '#14161c': '#18211b', '#20242c': '#1b231d', '#161922': '#141a16',
    '#07080a': '#0a0d0b', '#060708': '#0a0d0b', '#050608': '#090c0a',
    '#dde2ee': '#ece6d3', '#6b7280': '#8f998b',
    # site accent (indigo -> gold)
    '#5b6aff': '#e3a83f', '#8892ff': '#efc06a', '#5b7fff': '#7fa58a', '#87a0ff': '#a3c4ab', '#3a5bd0': '#4f7a5e',
    # game neons -> earthy
    '#00d4ff': '#4fa3a5', '#60e8ff': '#7fc6c4', '#00e5cc': '#5bab94', '#50f0d8': '#8acbb5',
    '#7c5cfc': '#8f7fc0', '#a58aff': '#b4a8dc', '#5b3fd4': '#9a6fa8', '#8b6fff': '#bf9bcb',
    '#2dd4a0': '#7fae7a', '#5eefc0': '#a6cb9f', '#f97316': '#d9823b', '#fb923c': '#eaa266',
    '#f0b429': '#d6a232', '#ffd166': '#e9c26b', '#818cf8': '#7c8fb0', '#a5b4fc': '#a3b3cd',
    '#39d353': '#8aa64a', '#7ce88f': '#adc672', '#3ecf8e': '#8fbf7f', '#f45b69': '#e07b62',
    '#c4843a': '#e07b62', '#e0a85a': '#eca08b',
    '#2d9b6f': '#4f9a72', '#4ecf9a': '#7fc29c', '#1e8e8e': '#3f8f8a', '#36cece': '#70bab4',
}
RGB = {
    '91,106,255': '227,168,63', '136,146,255': '239,192,106', '0,212,255': '79,163,165',
    '96,232,255': '127,198,196', '0,229,204': '91,171,148', '124,92,252': '143,127,192',
    '165,138,255': '180,168,220', '91,63,212': '154,111,168', '45,212,160': '127,174,122',
    '240,180,41': '214,162,50', '249,115,22': '217,130,59', '129,140,248': '124,143,176',
    '57,211,83': '138,166,74', '62,207,142': '143,191,127', '244,91,105': '224,123,98',
    '196,132,58': '224,123,98', '45,155,111': '79,154,114', '30,142,142': '63,143,138',
    '91,127,255': '127,165,138',
}
FONT_LINK = re.compile(r'\s*<link[^>]+fonts\.googleapis\.com/css2[^>]*>')
PRECONNECT = re.compile(r'\s*<link rel="preconnect" href="https://fonts\.(googleapis|gstatic)\.com"[^>]*>')
# white text inside a CSS rule whose background is an accent var -> dark text
ACCENT_RULE = re.compile(r'\{[^{}]*background(?:-color)?:\s*var\(--[a-z0-9-]*accent\)[^{}]*\}')

def fix_rule(m):
    return re.sub(r'color:\s*#fff(?:fff)?\b', 'color: #101511', m.group(0))

changed = 0
for f in files:
    s = orig = open(f, encoding='utf-8').read()
    for a, b in HEX.items():
        s = re.sub(re.escape(a) + r'(?![0-9a-fA-F])', b, s, flags=re.I)
    for a, b in RGB.items():
        s = re.sub(r'rgba?\(\s*' + r'\s*,\s*'.join(a.split(',')) + r'\s*,',
                   lambda m, b=b: m.group(0).split('(')[0] + '(' + b + ',', s)
    s = s.replace("'IBM Plex Sans'", "'DM Sans'").replace('"IBM Plex Sans"', '"DM Sans"')
    s = s.replace("'IBM Plex Mono'", "'DM Mono'").replace('"IBM Plex Mono"', '"DM Mono"')
    s = s.replace('IBM+Plex', 'DM')  # stray references
    s = ACCENT_RULE.sub(fix_rule, s)
    if f.endswith('.html'):
        s = FONT_LINK.sub('', s)
        s = PRECONNECT.sub('', s)
        if '/theme.css' not in s:
            s = s.replace('</head>', '<link rel="stylesheet" href="/theme.css">\n</head>', 1)
    if s != orig:
        open(f, 'w', encoding='utf-8').write(s)
        changed += 1
print(f'{changed} files updated')
