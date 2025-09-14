import { chromium } from "playwright";
import fs from "fs";
import { Parser } from "json2csv";

const BASE_URL =
  "https://www.niche.com/k12/search/best-schools/?gradeLevel=elementary&gradeMax=-1,5&type=private&page=";
const NUM_PAGES = 150; // Changed to 10 for testing multiple pages
const FILE_NAME = "schools.csv";
const AUTH_FILE = "auth.json";
const CONCURRENT_BROWSERS = 5; // Number of browsers to run simultaneously

// 🎭 Fake fingerprints pool
const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
];

const VIEWPORTS = [
  { width: 800, height: 600 },
  { width: 900, height: 700 },
  { width: 850, height: 650 },
  { width: 750, height: 550 }
];

// 🎯 NestJS-style logger
class Logger {
  static getTimestamp() {
    const now = new Date();
    return `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
  }

  static log(message, context = 'Application') {
    console.log(`\x1b[32m[${context}]\x1b[0m ${this.getTimestamp()} - \x1b[32mLOG\x1b[0m - ${message}`);
  }

  static error(message, context = 'Application') {
    console.log(`\x1b[31m[${context}]\x1b[0m ${this.getTimestamp()} - \x1b[31mERROR\x1b[0m - ${message}`);
  }

  static warn(message, context = 'Application') {
    console.log(`\x1b[33m[${context}]\x1b[0m ${this.getTimestamp()} - \x1b[33mWARN\x1b[0m - ${message}`);
  }

  static debug(message, context = 'Application') {
    console.log(`\x1b[36m[${context}]\x1b[0m ${this.getTimestamp()} - \x1b[36mDEBUG\x1b[0m - ${message}`);
  }

  static success(message, context = 'Application') {
    console.log(`\x1b[32m[${context}]\x1b[0m ${this.getTimestamp()} - \x1b[32mSUCCESS\x1b[0m - ${message}`);
  }
}

// 🚀 Enhanced stealth browser
async function launchStealth(browserIndex = 0) {
  const randomUA = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
  const randomVP = VIEWPORTS[Math.floor(Math.random() * VIEWPORTS.length)];

  Logger.debug(`Launching browser ${browserIndex + 1} with UA: ${randomUA.substring(0, 50)}...`, 'BrowserLauncher');

  const browser = await chromium.launch({
    headless: false,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-accelerated-2d-canvas",
      "--no-first-run",
      "--no-zygote",
      "--disable-gpu",
      "--disable-blink-features=AutomationControlled",
      "--disable-web-security",
      "--disable-features=VizDisplayCompositor",
      "--window-size=" + randomVP.width + "," + randomVP.height,
      "--disable-infobars",
      "--disable-notifications",
      "--disable-popup-blocking",
      `--window-position=${(browserIndex % 3) * 300 + 50},${Math.floor(browserIndex / 3) * 200 + 50}` // Arrange browsers in grid
    ],
  });

  // Load existing session if available
  const contextOptions = fs.existsSync(AUTH_FILE) 
    ? { storageState: AUTH_FILE }
    : {
        userAgent: randomUA,
        viewport: randomVP,
        locale: 'en-US',
        timezoneId: 'America/New_York'
      };

  const context = await browser.newContext(contextOptions);

  // 🎯 Advanced anti-detection scripts
  await context.addInitScript(() => {
    // Remove webdriver property
    Object.defineProperty(navigator, 'webdriver', {
      get: () => undefined,
    });

    // Mock chrome object
    Object.defineProperty(window, 'chrome', {
      writable: true,
      enumerable: true,
      configurable: false,
      value: {
        runtime: {},
        loadTimes: function() {},
        csi: function() {},
      },
    });

    // Mock permissions
    const originalQuery = window.navigator.permissions.query;
    window.navigator.permissions.query = (parameters) => (
      parameters.name === 'notifications' ?
        Promise.resolve({ state: 'granted', name: 'notifications', onchange: null, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) :
        originalQuery(parameters)
    );

    // Mock plugins
    Object.defineProperty(navigator, 'plugins', {
      get: () => [
        {
          0: {
            type: "application/x-google-chrome-pdf",
            suffixes: "pdf",
            description: "Portable Document Format",
            enabledPlugin: Plugin
          },
          description: "Portable Document Format",
          filename: "internal-pdf-viewer",
          length: 1,
          name: "Chrome PDF Plugin"
        }
      ]
    });

    // Mock languages
    Object.defineProperty(navigator, 'languages', {
      get: () => ['en-US', 'en']
    });
  });

  Logger.success(`Browser ${browserIndex + 1} launched successfully`, 'BrowserLauncher');
  return { browser, context, browserIndex };
}

// 🔹 Thread-safe CSV writer
const csvWriteLock = new Set();
function appendToCSV(record, isFirst = false) {
  try {
    // Simple lock mechanism
    while (csvWriteLock.has('writing')) {
      // Wait a bit if another thread is writing
      require('child_process').execSync('sleep 0.01', {stdio: 'ignore'});
    }
    
    csvWriteLock.add('writing');
    const parser = new Parser({ header: isFirst });
    const csv = parser.parse([record]) + "\n";
    fs.appendFileSync(FILE_NAME, csv);
    csvWriteLock.delete('writing');
    
    Logger.debug(`Data written to CSV: ${record.name || 'Unknown'}`, 'CSVWriter');
  } catch (error) {
    csvWriteLock.delete('writing');
    Logger.error(`Error writing to CSV: ${error.message}`, 'CSVWriter');
  }
}

// 🎲 Random delay function
function randomDelay(min = 2000, max = 5000) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// 🔹 Enhanced search page scraper with retry logic
async function scrapeSearchPage(page, url, browserIndex, retryCount = 0) {
  const maxRetries = 3;
  const context = `Browser-${browserIndex + 1}`;
  
  try {
    Logger.log(`Scraping search page: ${url} (attempt ${retryCount + 1})`, context);
    
    await page.goto(url, { 
      waitUntil: "networkidle",
      timeout: 30000 
    });

    // Random human-like behavior
    await page.mouse.move(
      Math.random() * 1000, 
      Math.random() * 800
    );
    
    // Wait and check for anti-bot challenges
    const delay = randomDelay(3000, 7000);
    Logger.debug(`Waiting ${delay}ms for page to load completely`, context);
    await page.waitForTimeout(delay);

    // Handle different anti-bot scenarios
    const challengeSelectors = [
      'text="Press & Hold"',
      '[data-testid="challenge"]',
      '.cf-challenge-form',
      '#challenge-form',
      '.captcha'
    ];

    let challengeDetected = false;
    for (const selector of challengeSelectors) {
      if (await page.$(selector)) {
        challengeDetected = true;
        Logger.warn(`Anti-bot challenge detected: ${selector}`, context);
        Logger.warn("Please solve the challenge manually in the browser...", context);
        
        // Wait for user to solve challenge
        await page.waitForTimeout(60000);
        
        // Save session after challenge is solved
        await page.context().storageState({ path: AUTH_FILE });
        Logger.success("Session saved after challenge resolution", context);
        break;
      }
    }

    // Wait for search results to load
    await page.waitForSelector(".search-results__list__item", { 
      timeout: 15000 
    });

    // Extract school links with error handling
    const links = await page.$$eval(
      ".search-results__list__item a.search-result__link",
      (els) => els.map((a) => a.href).filter(href => href && href.includes('/k12/'))
    );

    Logger.success(`Found ${links.length} school links`, context);
    return links;

  } catch (error) {
    Logger.error(`Error scraping search page: ${error.message}`, context);
    
    if (retryCount < maxRetries) {
      const retryDelay = randomDelay(10000, 20000); // Longer delay for retries
      Logger.warn(`🔄 Retrying in ${retryDelay/1000}s... (attempt ${retryCount + 2}/${maxRetries + 1})`, context);
      await page.waitForTimeout(retryDelay);
      return scrapeSearchPage(page, url, browserIndex, retryCount + 1);
    }
    
    Logger.error(`❌ Max retries (${maxRetries}) exceeded for page`, context);
    return [];
  }
}


// 🔹 Process single page with dedicated browser
async function processPage(pageNum, firstRowTracker, browserPool) {
  const context = `PageProcessor-${pageNum}`;
  Logger.log(`Starting to process page ${pageNum}`, context);
  
  // Get browser from pool instead of creating new one
  const browserIndex = (pageNum - 1) % CONCURRENT_BROWSERS;
  const { browser, context: browserContext } = browserPool[browserIndex];
  const page = await browserContext.newPage();
  
  let processedCount = 0;
  let errorCount = 0;

  try {
    const searchUrl = `${BASE_URL}${pageNum}`;
    const schoolLinks = await scrapeSearchPage(page, searchUrl, browserIndex);

    if (schoolLinks.length === 0) {
      Logger.warn(`No schools found on page ${pageNum}, skipping...`, context);
      return { processedCount, errorCount };
    }

    for (const [index, link] of schoolLinks.entries()) {
      try {
        Logger.log(`Processing school ${index + 1}/${schoolLinks.length} on page ${pageNum}`, context);
        
        // Navigate to school page instead of creating new browser
        await page.goto(link, { 
          waitUntil: "domcontentloaded",
          timeout: 30000 
        });

        // Add stealth scripts to page
        await page.addInitScript(() => {
          Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
        });

        // Human-like behavior
        await page.mouse.move(Math.random() * 500, Math.random() * 500);
        const schoolDelay = randomDelay(2000, 4000);
        Logger.debug(`Waiting ${schoolDelay}ms before scraping content`, context);
        await page.waitForTimeout(schoolDelay);

        // Wait for main content
        await page.waitForSelector(".postcard__content--primary h1", {
          timeout: 15000,
        });

        // Section 1: Basic info
        const section1 = await page.evaluate(() => {
          const safeText = (sel) => {
            try {
              return document.querySelector(sel)?.innerText?.trim() || "";
            } catch {
              return "";
            }
          };
          
          return {
            name: safeText(".postcard__content--primary h1"),
            overallGrade: safeText(".postcard__attr--has-grade .niche__grade"),
            type: safeText(".postcard__attrs li:nth-child(2)"),
            grades: safeText(".postcard__attrs li:nth-child(3)"),
            location: safeText(".postcard__attr.postcard-fact--location"),
            reviews: safeText(".postcard__attr.postcard__attr--has-reviews span:last-child"),
          };
        });

        // Try to load about section
        try {
          await page.waitForSelector("#about", { timeout: 8000 });
          await page.waitForTimeout(randomDelay(1000, 2000));
        } catch {
          Logger.debug(`No #about section found for ${section1.name}`, context);
        }

        // Section 2: Contact info and tags
        const section2 = await page.evaluate(() => {
          const safeHref = (sel) => {
            try {
              return document.querySelector(sel)?.href || "";
            } catch {
              return "";
            }
          };
          
          const safeText = (sel) => {
            try {
              return document.querySelector(sel)?.innerText?.trim() || "";
            } catch {
              return "";
            }
          };

          const website = safeHref(".fact-with-icon--website a") || safeHref(".school-website a");
          const phone = safeText(".fact-with-icon--telephone a") || safeText(".school-phone");
          const address = safeText(".fact-with-icon--address address") || safeText(".school-address");
          
          let tags = "";
          try {
            tags = [...document.querySelectorAll(".search-tags__wrap__list__tag a")]
              .map((el) => el.textContent?.trim() || "")
              .join(", ");
          } catch {
            tags = "";
          }

          return { website, phone, address, tags };
        });

        const schoolData = { url: link, ...section1, ...section2 };
        
        // Check if this is the first row across all processes
        const isFirstRow = firstRowTracker.isFirst;
        if (isFirstRow) {
          firstRowTracker.isFirst = false;
        }
        
        appendToCSV(schoolData, isFirstRow);
        processedCount++;
        
        Logger.success(`Saved school data: ${schoolData.name || 'Unknown'}`, context);
        
        // Random delay between schools
        const schoolDelay2 = randomDelay(3000, 8000);
        Logger.debug(`Waiting ${schoolDelay2}ms before next school...`, context);
        await page.waitForTimeout(schoolDelay2);
        
      } catch (error) {
        errorCount++;
        Logger.error(`Failed to process school ${index + 1} on page ${pageNum}: ${error.message}`, context);
      }
    }
    
  } catch (error) {
    Logger.error(`Critical error processing page ${pageNum}: ${error.message}`, context);
    errorCount++;
  } finally {
    Logger.log(`Closing page for page ${pageNum}`, context);
    await page.close();
    Logger.success(`Page ${pageNum} completed. Processed: ${processedCount}, Errors: ${errorCount}`, context);
  }

  return { processedCount, errorCount };
}

// 🔹 Main orchestrator with parallel processing
async function main() {
  Logger.log("Starting Enhanced Niche.com School Scraper with Parallel Processing", 'MainProcess');
  
  // Clear old file
  if (fs.existsSync(FILE_NAME)) {
    fs.unlinkSync(FILE_NAME);
    Logger.log("Cleared old CSV file", 'MainProcess');
  }

  // Create browser pool
  Logger.log(`Creating browser pool with ${CONCURRENT_BROWSERS} browsers`, 'MainProcess');
  const browserPool = [];
  for (let i = 0; i < CONCURRENT_BROWSERS; i++) {
    const browserInstance = await launchStealth(i);
    browserPool.push(browserInstance);
  }

  // Shared tracker for first row
  const firstRowTracker = { isFirst: true };
  let totalProcessed = 0;
  let totalErrors = 0;

  try {
    // Process pages in chunks
    for (let startPage = 1; startPage <= NUM_PAGES; startPage += CONCURRENT_BROWSERS) {
      const endPage = Math.min(startPage + CONCURRENT_BROWSERS - 1, NUM_PAGES);
      const pageRange = [];
      
      for (let page = startPage; page <= endPage; page++) {
        pageRange.push(page);
      }
      
      Logger.log(`Processing pages ${startPage}-${endPage} concurrently`, 'MainProcess');
      
      // Process pages in parallel
      const promises = pageRange.map(pageNum => processPage(pageNum, firstRowTracker, browserPool));
      const results = await Promise.allSettled(promises);
      
      // Collect results
      results.forEach((result, index) => {
        const pageNum = pageRange[index];
        if (result.status === 'fulfilled') {
          totalProcessed += result.value.processedCount;
          totalErrors += result.value.errorCount;
          Logger.success(`Page ${pageNum} completed successfully`, 'MainProcess');
        } else {
          Logger.error(`Page ${pageNum} failed: ${result.reason}`, 'MainProcess');
          totalErrors++;
        }
      });
      
      // Delay between chunks if not the last chunk
      if (endPage < NUM_PAGES) {
        const chunkDelay = randomDelay(15000, 25000);
        Logger.log(`Waiting ${chunkDelay}ms before processing next chunk...`, 'MainProcess');
        await new Promise(resolve => setTimeout(resolve, chunkDelay));
      }
    }
    
  } catch (error) {
    Logger.error(`Critical error in main process: ${error.message}`, 'MainProcess');
  } finally {
    // Close all browsers in pool
    Logger.log("Closing browser pool", 'MainProcess');
    for (const { browser } of browserPool) {
      try {
        await browser.close();
      } catch (error) {
        Logger.error(`Error closing browser: ${error.message}`, 'MainProcess');
      }
    }
    
    Logger.success(`Scraping completed!`, 'MainProcess');
    Logger.log(`Total schools processed: ${totalProcessed}`, 'MainProcess');
    Logger.error(`Total errors: ${totalErrors}`, 'MainProcess');
    Logger.log(`Data saved in: ${FILE_NAME}`, 'MainProcess');
  }
}

// Handle process termination gracefully
process.on('SIGINT', () => {
  Logger.warn('Scraping interrupted by user', 'ProcessManager');
  process.exit(0);
});

main().catch(error => {
  Logger.error(`Fatal error: ${error.message}`, 'MainProcess');
  process.exit(1);
});