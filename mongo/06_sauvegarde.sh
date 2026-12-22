#!/bin/sh
# Usage : MONGO_URI="mongodb://localhost:27017" sh mongo/06_sauvegarde.sh
URI="${MONGO_URI:-mongodb://localhost:27017}"
mkdir -p sauvegarde
mongodump --uri "$URI" --db uaz_tickets --gzip --archive=sauvegarde/uaz_tickets.archive || exit 1
mongorestore --uri "$URI" --gzip --archive=sauvegarde/uaz_tickets.archive \
  --nsFrom 'uaz_tickets.*' --nsTo 'uaz_tickets_verif.*' --drop || exit 1
for c in utilisateurs projets tickets commentaires jetons taches_archive; do
  a=$(mongosh "$URI/uaz_tickets" --quiet --eval "db.$c.countDocuments()")
  b=$(mongosh "$URI/uaz_tickets_verif" --quiet --eval "db.$c.countDocuments()")
  [ "$a" = "$b" ] && echo "$c : $a = $b OK" || echo "$c : $a != $b DIFFÉRENT"
done
