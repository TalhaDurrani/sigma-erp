/* eslint-disable @typescript-eslint/no-require-imports */
require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const fixture = JSON.parse(fs.readFileSync('tests/.pos-fixture.json', 'utf8'));
const database = process.argv[2] || fixture.masterDatabase;
if (!/^sigma_pos_master_[0-9]+$/.test(database)) throw Error('Dedicated POS master database required');
const url = new URL(process.env.MASTER_DATABASE_URL); url.pathname = '/' + database;
process.env.MASTER_DATABASE_URL = url.toString();
require('../scripts/pos-dev.cjs');
