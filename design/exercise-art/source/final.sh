cd "$(dirname "$0")"; mkdir -p cache
for i in 0 1 2 3; do python3 final.py $i "$@" & done; wait; echo ok
