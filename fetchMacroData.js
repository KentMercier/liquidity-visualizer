import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outputPath = path.join(__dirname, 'public', 'macro_state.json');

// Helper to fetch Yahoo Finance Chart Data (24h change)
async function getYahooFinanceChange(ticker) {
    try {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}?interval=1d&range=2d`;
        const response = await fetch(url);
        const data = await response.json();
        
        const closePrices = data.chart.result[0].indicators.quote[0].close;
        const previousClose = closePrices[0];
        const currentClose = closePrices[closePrices.length - 1];
        
        return ((currentClose - previousClose) / previousClose) * 100;
    } catch (error) {
        console.error(`Error fetching data for ${ticker}:`, error.message);
        return 0; 
    }
}

// Helper to fetch CoinGecko Data (Digital Assets)
async function getCryptoChange() {
    try {
        const url = 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true';
        const response = await fetch(url);
        const data = await response.json();
        return data.bitcoin.usd_24h_change;
    } catch (error) {
        console.error('Error fetching crypto data:', error.message);
        return 0;
    }
}

// Main Execution
async function buildMacroState() {
    console.log(`[${new Date().toLocaleTimeString()}] Fetching live macro liquidity data...`);

    // Fetch all 7 macro proxies concurrently
    const [sp500, dxy, tnx, btc, oil, reit, corpDebt] = await Promise.all([
        getYahooFinanceChange('^GSPC'),    // Global Equities 
        getYahooFinanceChange('DX-Y.NYB'), // Cash Reserves (DXY)
        getYahooFinanceChange('^TNX'),     // Treasury Bonds
        getCryptoChange(),                 // Digital Assets Unified
        getYahooFinanceChange('CL=F'),     // Commodities (Crude Oil)
        getYahooFinanceChange('VNQ'),      // Real Estate
        getYahooFinanceChange('HYG')       // Corporate Credit
    ]);

    const macroState = {
        timestamp: new Date().toISOString(),
        continents: {
            equities: { momentum: parseFloat(sp500.toFixed(2)) },
            cash: { momentum: parseFloat(dxy.toFixed(2)) },
            treasuries: { momentum: parseFloat(tnx.toFixed(2)) },
            crypto: { momentum: parseFloat(btc.toFixed(2)) },
            commodities: { momentum: parseFloat(oil.toFixed(2)) },
            realestate: { momentum: parseFloat(reit.toFixed(2)) },
            corporate: { momentum: parseFloat(corpDebt.toFixed(2)) }
        },
        pipelines: [
            // Original Pipelines
            { from: 'treasuries', to: 'equities', velocity: parseFloat((sp500 - tnx).toFixed(2)) },
            { from: 'cash', to: 'crypto', velocity: parseFloat((btc - dxy).toFixed(2)) },
            { from: 'equities', to: 'cash', velocity: parseFloat((dxy - sp500).toFixed(2)) },
            
            // New Expanded Pipelines
            { from: 'commodities', to: 'equities', velocity: parseFloat((sp500 - oil).toFixed(2)) },
            { from: 'cash', to: 'realestate', velocity: parseFloat((reit - dxy).toFixed(2)) },
            { from: 'treasuries', to: 'corporate', velocity: parseFloat((corpDebt - tnx).toFixed(2)) }, // Risk-on debt flow
            { from: 'corporate', to: 'equities', velocity: parseFloat((sp500 - corpDebt).toFixed(2)) }
        ]
    };

    fs.writeFileSync(outputPath, JSON.stringify(macroState, null, 2));
    console.log(`✅ Macro state successfully updated. Sleeping for 5 minutes.`);
}

// 1. Run immediately on startup
buildMacroState();

// 2. Set the automated background loop (300,000 milliseconds = 5 minutes)
setInterval(buildMacroState, 300000);