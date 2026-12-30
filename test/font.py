# 只把網頁用到的字放進 font.woff2。用法：python3 test/font.py 原字型.ttf
import sys,subprocess,pathlib
from fontTools.ttLib import TTFont
r=pathlib.Path(__file__).parent.parent
t=''.join((r/f).read_text() for f in('index.html','app.js','robot.js'))
c=sorted({x for x in t if ord(x)>=32}|set(map(chr,range(32,127))))
have=TTFont(sys.argv[1]).getBestCmap();print('字型沒有的字：',[x for x in c if ord(x) not in have])
subprocess.run([sys.executable,'-m','fontTools.subset',sys.argv[1],'--text='+''.join(c),'--flavor=woff2','--name-IDs=*',f'--output-file={r}/font.woff2'],check=True)
# 原字型保留了 huninn 這個名字，裁過字的版本依授權要改名
f=TTFont(r/'font.woff2')
for n in f['name'].names:
    if n.nameID in(1,3,4,6,16): n.string='LiangLiang'
f.save(r/'font.woff2')
