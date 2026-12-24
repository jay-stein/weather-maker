# The full retest, step by step. usage: bash retest.sh ROOT SITE DIR N   (run from ROOT)
set -e; R=$1; S=$(realpath $2); D=$3; N=$4; rm -rf $D; mkdir -p $D/data/air $D/data/wind $D/run $D/out; for f in $S/data/*; do b=$(basename $f); [ $b = air ] || [ $b = wind ] || [ $b = city ] || ln -s $f $D/data/$b; done; mkdir -p $D/data/city; cp $S/*.js $D/
four(){ for i in 0 1 2 3; do "$@" $i 4 & done; wait; }
python3 code/retest.py $R $S $D prep $N
four node code/retest.js $D $R $D near
ONLY="$(python3 -c "import json;print(*json.load(open('$D/keys.json')))")" python3 code/windbank.py $R $D/run/wb 48 odd
python3 -c "import pickle;[open('$D/data/wind/'+k+'.bin','wb').write(v.tobytes()) for k,v in pickle.load(open('$D/run/wb/dir.pkl','rb')).items()]"
for i in 0 1 2 3; do SHAPES=air/shapes.json node code/suddenfit.js $D build/sudden_real.json odd $D/keys.json $D/run/sud $i 4 & done; wait
python3 -c "import json,glob;json.dump({k:v for f in glob.glob('$D/run/sud.[0-9]') for k,v in json.load(open(f)).items()},open('$D/run/sudden.json','w'))"
four node code/retest.js $D $R $D wet
for i in 0 1 2 3; do node code/fine.js $D $i 4 60 2 air & done; wait
for i in 0 1 2 3; do node code/tails.js $R $D 100 $D/run/t $i 4 & done; wait
python3 code/retest.py $R $S $D tail
for i in 0 1 2 3; do node code/stormlevel.js $D /tmp/numodd.json $D/run/storm $i 4 $D/keys.json & done; wait
python3 -c "
import json,glob
for f in glob.glob('$D/run/storm.[0-9]'):
    for k,v in json.load(open(f)).items(): p='$D/data/air/'+k+'.json';c=json.load(open(p));c['numbers']['storm']=v;json.dump(c,open(p,'w'))"
python3 -c "import json;json.dump({k:{} for k in json.load(open('$D/keys.json'))},open('$D/run/none.json','w'))"
for i in 0 1 2 3; do LEVELS=1 node code/gustrun.js $D $D/keys.json 14 $D/run/none.json $D/run/peak $i 4 & done; wait
python3 code/retest.py $R $S $D peaks
four node code/retest.js $D $R $D run
python3 code/retest.py $R $S $D score
