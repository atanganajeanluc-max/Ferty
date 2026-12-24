# Installer Ferty sur le VPS

Pour un test sans nom de domaine, utilisez `IP-AVEC-TIRETS.sslip.io`
(ex. IP 12.34.56.78 -> `12-34-56-78.sslip.io`). HTTPS est obligatoire pour Ferty.

1. Connectez-vous au serveur (terminal du site Spaceship, ou `ssh root@IP`).
2. Téléchargez et lancez le script :

       curl -fsSLO https://raw.githubusercontent.com/atanganajeanluc-max/Ferty/fix/production/deploy/install.sh
       sudo bash install.sh 12-34-56-78.sslip.io

3. Au premier passage, le script s'arrête : remplissez `/opt/ferty/.env`
   (`nano /opt/ferty/.env`) avec les valeurs de `.env.example`. Puis relancez la commande de l'étape 2.
4. Ouvrez `https://VOTRE-DOMAINE/api/health`.

Ne publiez jamais le fichier `.env`.
