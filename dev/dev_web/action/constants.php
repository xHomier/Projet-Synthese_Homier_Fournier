<?php
//  Nom fichier: constants.php
//  Auteur: Alexandre Homier
//  Description: Informations de connection BD.
//  Date: 25 mai 2022
// Les informations de connexion ne sont plus dans le code : définir les variables d'environnement.
define("DB_HOST", getenv("DB_HOST") ?: "");
define("DB_USER", getenv("DB_USER") ?: "");
define("DB_PASS", getenv("DB_PASS") ?: "");