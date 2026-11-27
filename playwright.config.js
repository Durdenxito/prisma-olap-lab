import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests/browser',use:{baseURL:process.env.APP_URL||'http://127.0.0.1:4210',viewport:{width:1440,height:1100}},webServer:process.env.APP_URL?undefined:{command:'npm run preview',url:'http://127.0.0.1:4210',reuseExistingServer:!process.env.CI},reporter:[['list'],['html',{open:'never'}]]});
