// JK STUDY HUB - MASTER E-COMMERCE ENGINE v3.0
// Cart, Wishlist, Orders Tracking, Unified Google Auth & Razorpay Live Integration

const RAZORPAY_KEY = "rzp_live_TjJ6bv39yo6Gds";
const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbw2onZMdMGJ2Z3Hzgr35yZUo-fl1UYNU5X-a9RS5EeXwKg86xBc0u6Tm3bk4fsOXd5rPA/exec";

// Network Retry Engine with Exponential Backoff
async function fetchWithRetry(url, options = {}, retries = 2, delayMs = 1500) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, options);
      if (!res.ok && attempt < retries) {
        await new Promise(r => setTimeout(r, delayMs * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, delayMs * (attempt + 1)));
      } else {
        throw err;
      }
    }
  }
}

const PERMANENTLY_HIDDEN_CATALOG_NAMES = new Set([
  'jk study hub',
  'special 12th medical all in one session starter combo bundle',
  'special 12th all in one session starter combo bundle',
  'special 12th all in one session starter combo',
  'special 11th all in one session starter combo',
  'spiral bundle for class 10th',
  'class 11th med note making copies',
  'class 12th med spiral bundle',
  'class 12th med spiral bundle 500 pages'
]);

const PERMANENTLY_HIDDEN_CATALOG_IDS = new Set([
  'PRD-1794728727207', // Test ₹2 Physical Education listing
  'PRD-1795546548217', // Duplicate Glue Gun entry in exam-kits (replaced by PRD-1795546693982 in stationery)
  'OD1792945161265833', // Legacy cancelled order mis-tagged as CATALOG_PRODUCT
  'PRD-1795537224571', // Permanently removed SPIRAL BUNDLE FOR CLASS 10TH
  'PRD-1795539734398', // Permanently removed CLASS 11TH-MED NOTE MAKING COPIES
  'PRD-1795541254949'  // Permanently removed CLASS 12TH-MED SPIRAL BUNDLE
]);

// One-time unhide of all previously added products and stale price cache reset
(function unhideAddedCatalogProductsOnce() {
  try {
    if (localStorage.getItem('jk_unhide_all_added_20261127') !== 'true') {
      localStorage.setItem('jk_deleted_catalog_ids', '[]');
      localStorage.setItem('jk_unhide_all_added_20261127', 'true');
    }
    if (localStorage.getItem('jk_lock_canonical_prices_20261127') !== 'true') {
      localStorage.removeItem('jk_custom_prices');
      localStorage.removeItem('jk_custom_mrps');
      localStorage.setItem('jk_lock_canonical_prices_20261127', 'true');
    }
    if (localStorage.getItem('jk_fix_bookset_cat_20261127') !== 'true') {
      localStorage.removeItem('jk_custom_products');
      localStorage.removeItem('jk_uploaded_catalog');
      localStorage.setItem('jk_fix_bookset_cat_20261127', 'true');
    }
    if (localStorage.getItem('jk_fix_dup_prices_20261127') !== 'true') {
      localStorage.removeItem('jk_custom_prices');
      localStorage.removeItem('jk_custom_mrps');
      localStorage.setItem('jk_fix_dup_prices_20261127', 'true');
    }
    if (localStorage.getItem('jk_zero_cod_fee_20261204') !== 'true') {
      try {
        localStorage.removeItem('jk_district_rates');
      } catch (err) {}
      localStorage.setItem('jk_zero_cod_fee_20261204', 'true');
    }
    if (localStorage.getItem('jk_split_psb_20261204') !== 'true') {
      try {
        localStorage.removeItem('jk_district_rates');
        ['jk_saved_checkout_address_v1', 'jk_customer_profile'].forEach(k => {
          const raw = localStorage.getItem(k);
          if (raw && raw.includes('Pattan/Sopore/Baramulla')) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed.city === 'string' && parsed.city.includes('Pattan/Sopore/Baramulla')) {
              parsed.city = parsed.pin === '193201' || parsed.pin === '193202' ? 'Sopore' : (parsed.pin === '193121' ? 'Pattan' : 'Baramulla');
            }
            localStorage.setItem(k, JSON.stringify(parsed));
          }
        });
      } catch (err) {}
      localStorage.setItem('jk_split_psb_20261204', 'true');
    }
  } catch (e) {}
})();

function normalizeCatalogIdentity(value) {
  return String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function getDeletedCatalogIdentities() {
  try {
    const deleted = JSON.parse(localStorage.getItem('jk_deleted_catalog_ids') || '[]');
    return new Set(Array.isArray(deleted) ? deleted.map(normalizeCatalogIdentity).filter(Boolean) : []);
  } catch (error) {
    console.warn('Could not read the deleted catalog list:', error);
    return new Set();
  }
}

function isDeletedCatalogProduct(product) {
  if (!product) return false;
  const rawId = String(product.id || product.productId || '').trim();
  if (PERMANENTLY_HIDDEN_CATALOG_IDS.has(rawId) || /^OD\d+/i.test(rawId)) return true;

  const name = normalizeCatalogIdentity(product.name || product.title);
  if (PERMANENTLY_HIDDEN_CATALOG_NAMES.has(name)) return true;

  const deletedIdentities = getDeletedCatalogIdentities();
  return [product.id, product.productId, product.name, product.title]
    .map(normalizeCatalogIdentity)
    .some(identity => identity && deletedIdentities.has(identity));
}

function purgeDeletedCatalogCache() {
  ['jk_custom_products', 'jk_uploaded_catalog'].forEach(storageKey => {
    try {
      const cached = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (!Array.isArray(cached)) return;
      const visible = cached.filter(product => !isDeletedCatalogProduct(product));
      if (visible.length !== cached.length) {
        localStorage.setItem(storageKey, JSON.stringify(visible));
      }
    } catch (error) {
      console.warn(`Could not clean ${storageKey}:`, error);
    }
  });
}

function rememberDeletedCatalogProduct(product) {
  const identities = [product && product.id, product && product.productId, product && product.name, product && product.title]
    .map(normalizeCatalogIdentity)
    .filter(Boolean);
  if (!identities.length) return;

  try {
    const deleted = JSON.parse(localStorage.getItem('jk_deleted_catalog_ids') || '[]');
    const values = Array.isArray(deleted) ? deleted : [];
    const normalized = new Set(values.map(normalizeCatalogIdentity));
    identities.forEach(identity => {
      if (!normalized.has(identity)) values.push(identity);
    });
    localStorage.setItem('jk_deleted_catalog_ids', JSON.stringify(values));
  } catch (error) {
    console.error('Could not save the deleted catalog record:', error);
  }
  purgeDeletedCatalogCache();
  unregisterDeletedCatalogProduct(product);
}

function unregisterDeletedCatalogProduct(product) {
  const identity = normalizeCatalogIdentity(product && (product.name || product.title));
  if (!identity) return;

  if (typeof PRODUCT_CATALOG !== 'undefined') {
    Object.keys(PRODUCT_CATALOG).forEach(name => {
      if (normalizeCatalogIdentity(name) === identity) delete PRODUCT_CATALOG[name];
    });
  }
  if (typeof BOOK_CATALOG_DATA !== 'undefined' && Array.isArray(BOOK_CATALOG_DATA)) {
    for (let index = BOOK_CATALOG_DATA.length - 1; index >= 0; index--) {
      if (normalizeCatalogIdentity(BOOK_CATALOG_DATA[index].name) === identity) {
        BOOK_CATALOG_DATA.splice(index, 1);
      }
    }
  }
}

// ============================================================================
// MASTER J&K DISTRICT, AREA & PIN CODE DIRECTORY (ALL 20 DISTRICTS)
// Covers every local post office, town, college, hospital, and village
// ============================================================================
const JK_DISTRICT_PIN_AREAS = {
  "Srinagar": [
    { pin: "190001", area: "Lal Chowk, Srinagar GPO, Residency Road, Regal Chowk, Amirakadal, Kothi Bagh, Maisuma, Budshah Chowk, Exchange Road, Court Road", hub: "Central Business District" },
    { pin: "190002", area: "Nowhatta, Khanyar, Rainawari, Bohri Kadal, Zaina Kadal, Jamia Masjid Area, Saraf Kadal, Fateh Kadal, Kawdara, Gojwara, Naid Kadal", hub: "Downtown / Shahr-e-Khaas" },
    { pin: "190003", area: "Karan Nagar, SMHS Hospital, Kak Sarai, Safa Kadal, Chattabal, Noorbagh, Balgarden, Shireen Bagh, Wazeer Bagh", hub: "Medical College & Hospital Hub" },
    { pin: "190004", area: "Batamaloo, Bemina (Main & J&K Housing Colony), Tengpora, SD Colony, Firdousabad, Hamdania Colony, Bilal Colony", hub: "West Srinagar" },
    { pin: "190005", area: "Sonwar, Dalgate, Boulevard Road, Nehru Park, Gupkar, Church Lane, Ram Munshi Bagh, Badami Bagh Cantt, Shivpora", hub: "Dal Lake Tourist Corridor" },
    { pin: "190006", area: "Hazratbal, University of Kashmir (KU), Naseem Bagh, Habak, Hadoora, Saderbal, Mirak Shah Colony, Asaar-e-Sharief", hub: "University Campus Hub" },
    { pin: "190007", area: "Rajbagh, Zero Bridge, Kursoo Rajbagh, Jawahar Nagar North, Flood Spill Channel, Modern Hospital Road", hub: "South Srinagar" },
    { pin: "190008", area: "Soura, SKIMS Medical Institute, Anchar, 90 Feet Road, Buchpora Link, Awanta Bhawan, Nowshera Srinagar", hub: "SKIMS Hospital Zone" },
    { pin: "190009", area: "Jawahar Nagar, Mehjoor Nagar, Padshahi Bagh, Natipora Link, Bund Road", hub: "South Srinagar" },
    { pin: "190010", area: "Sanat Nagar, Rawalpora, Barzulla, Old Airport Road, Friends Colony, Industrial Estate Sanat Nagar", hub: "Uptown Srinagar" },
    { pin: "190011", area: "Chanapora, Natipora, Rambagh, Lal Nagar, Methan, Rose Lane, Gulberg Colony", hub: "Uptown Srinagar" },
    { pin: "190012", area: "Peerbagh, Hyderpora Bye-Pass, Nadirgund, Al-Farooq Colony, Badgam Road Junction", hub: "Uptown Bypass" },
    { pin: "190014", area: "Pantha Chowk, Lasjan, Nowgam Railway Station, Sempora, Athwajan, DPS Srinagar Area, Zewan", hub: "National Highway Hub" },
    { pin: "190015", area: "Hyderpora, Humhama, Airport Road, Galwanpora, Peerbagh Extension, Old Airport", hub: "Airport Corridor" },
    { pin: "190017", area: "Baghat Barzulla, Parray Pora, Baghat Chowk, Cooperative Colony, Education Hub", hub: "Coaching & Education Hub" },
    { pin: "190018", area: "Parimpora, Fruit Mandi, Shalteng, Mujgund, Lawaypora, Maloora, Khushipora", hub: "Commercial Fruit Mandi" },
    { pin: "190019", area: "Brein, Nishat, Dalgate, Ishber, Gupt Ganga, Cheshmashahi Road", hub: "East Dal Lake" },
    { pin: "190020", area: "Buchpora, Illahi Bagh, Umer Colony, Zakura Crossing, Gulab Bagh, Ahmad Nagar", hub: "North Srinagar" },
    { pin: "190021", area: "Shalimar, Harwan, Nishat Garden, Theed, New Theed, Dachigam National Park, Dara, Astanpora", hub: "Mughal Gardens Belt" },
    { pin: "190023", area: "Tailbal, Burzahama, Mulfaq, Hazratbal Extension, Gasoo", hub: "North Dal Lake" },
    { pin: "190024", area: "Kralpora Srinagar, Wathora Link, Machowa, Mochu", hub: "South Srinagar Link" },
    { pin: "190025", area: "Rangreth, SIDCO Industrial Complex, Old Airfield Base", hub: "Rangreth Tech Park" }
  ],
  "Pattan": [
    { pin: "193121", area: "Pattan Main Hub, Palhallan, Mirgund, Nihalpora, Hanjiwera, Tapper, Andergam, Yal, Zangam, Wanigam Pattan, Matipora, Renji, Sherpora", hub: "Pattan Hometown Express" }
  ],
  "Sopore": [
    { pin: "193201", area: "Sopore Town, Model Town, Main Chowk, Krankshivan Colony, Seer, Chinkipora, Warpora, Watlab, Zaloora, Dangerpora, Botingoo, Adipora, Arampora", hub: "Apple Capital Sopore" },
    { pin: "193202", area: "Tarzoo, Amargarh, Haigam Sopore, Sangrama Sopore", hub: "Sopore Sub-Hub" }
  ],
  "Baramulla": [
    { pin: "193101", area: "Baramulla Head Post Office, Old Town, Khanpora, Khadynar, Fatehgarh, Kanispora, Heavan, Malpora, Sultanpura, Rajghat, Chandoosa, Laridora, Gantamulla, Khawaja Bagh, Azad Gunj, Dewanbagh, Cariappa Park", hub: "Baramulla District HQ" },
    { pin: "193103", area: "Delina, Singhpora Khurd, Sangrama, Jhelum Valley Colony, Baramulla Degree College, Kanispora Link", hub: "Delina College Zone" },
    { pin: "193108", area: "Kreeri, Wagoora, Athoora, Wanigam, Kalantra, Dandmoh, Saloosa, Tilgam, Shrakwara", hub: "Kreeri-Wagoora Belt" },
    { pin: "193109", area: "Kunzer, Lalpora, Pinjoora, Dhobiwan, Hardu Shura, Mangloora", hub: "Kunzer Sub-Hub" },
    { pin: "193122", area: "Bijhama, Pehlipora, Lachipora, Limber", hub: "Bijhama Belt" },
    { pin: "193123", area: "Uri Town, Balkote, Kamalkote, Salamabad, Lagama, Mohura, Bandi, Gingal", hub: "Uri Sub-Division" },
    { pin: "193129", area: "Boniyar, Chandanwari, Rampur, Nowshera Uri, Bernate", hub: "Boniyar Sub-Division" },
    { pin: "193141", area: "Tangmarg, Ferozpora, Drung, Babareshi, Devpora, Treran", hub: "Tangmarg Foothills" },
    { pin: "193161", area: "Kunzer Sub-Post, Karhama, Khaipora, Reram", hub: "Kunzer Area" },
    { pin: "193301", area: "Binner, Balhama, Janbazpora, Khadinyar West", hub: "Binner Belt" },
    { pin: "193303", area: "Rafiabad, Watergam, Dangiwacha, Behrampora, Zethan, Rohama, Ladoora, Achabal Rafiabad, Chatloora, Yarbugh", hub: "Rafiabad Belt" },
    { pin: "193401", area: "Gulmarg, Tangmarg, Baba Reshi Shrine, Ferozpora, Kongdori Base", hub: "Gulmarg Ski Resort" },
    { pin: "193402", area: "Rohama, Dangiwacha, Hadipora, Pethseer, Ladoora Rafiabad", hub: "Rohama Sub-Division" },
    { pin: "193403", area: "Gulmarg Ski Resort, Apharwat, Golf Course Area", hub: "Gulmarg High Altitude" },
    { pin: "193404", area: "Uri Border Sub-Division, Salamabad Trade Center, Nanak Post", hub: "Uri Border Area" }
  ],
  "Budgam": [
    { pin: "191111", area: "Budgam Town H.O, Ompora, Railway Station Colony, Mirgund Budgam, Narkara, Sebdan, Arath, Arigam, Bandgam, Ichgam, Soibugh, Watterhail, Pallar", hub: "Budgam District HQ" },
    { pin: "191112", area: "Charar-i-Sharief (Shrine Town), Trajibal, Hapatnar, Kanidajan, Darwan Nowgam, Gogjipathri, Pakherpora, Raiyar", hub: "Historical Shrine City" },
    { pin: "191113", area: "Chadoora Town, Wathora, Nagam, Sogam Budgam, Rangar, Chattergam, Lalgam, Hanjura, Bogam Batapora, Brinjan, Hayatpora, Wanpora, Watakala", hub: "Chadoora Sub-Division" },
    { pin: "191114", area: "Charar-i-Sharief Sub-Office, Alamdar Colony, Gulshanabad", hub: "Alamdar Corridor" },
    { pin: "191115", area: "Khag, Drung Budgam, Poshker, Sitaharan, Sugen, Lashkoot, Habbar", hub: "Khag Valley" },
    { pin: "191116", area: "Khansahib, Raiyar, Doodhpathri Base, Yarikha, Kremshore, Gurwaith, Waterhail", hub: "Doodhpathri Valley" },
    { pin: "191121", area: "Magam Town, Agrikalan, Kanihama, Badran, Pethmakhama, Habak Tangmarg Link", hub: "Magam Central Market" },
    { pin: "193401", area: "Magam Sub-Post, Aripanthan, Rathsun, Chewdara, Sonpah", hub: "Magam-Beerwah Corridor" },
    { pin: "193411", area: "Beerwah Town, Kawoosa, Mazhama, Narbal, Gondipora, Zanigam, Utligam, Dachan Beerwah, Chewdarah, Chanthan Checkpora", hub: "Beerwah Sub-Division" },
    { pin: "190015", area: "Humhama, Sheikhpora, Old Airport, Railway Crossing, Ompora Housing Colony", hub: "Humhama Sub-Hub" },
    { pin: "190007", area: "Rangreth, SIDCO Industrial Complex, Gogra Mohalla", hub: "Rangreth Tech Zone" },
    { pin: "190021", area: "Hamhama SO, Airport Road Budgam", hub: "Airport Link" }
  ],
  "Anantnag": [
    { pin: "192101", area: "Anantnag Head Post (HPO), Lal Chowk, Reshi Bazar, KP Road, Janglat Mandi, Khanabal, Sarnal, Brinal Lamar, Bumthan, Chowgam, Monghal, Vessu, Ashajipora, Mattan Adda", hub: "Islamabad District HQ" },
    { pin: "192102", area: "Anantnag Court, Khanabal, Degree College Boys Anantnag, Mirbazar", hub: "Judicial & Educational Hub" },
    { pin: "192122", area: "Anantnag City Sub Office, Mehandi Kadal, Cheeni Chowk, Sherbagh", hub: "Old City Sub-Office" },
    { pin: "192124", area: "Bijbehara Town, Padgampora, Semthan, Arwani, Subhanpora, Pazalpora, Jablipora, Dupatyar", hub: "Bijbehara Sub-Division" },
    { pin: "192125", area: "Kanelwan, Srigufwara, Dachnipora, Khiram, Mehmoodabad", hub: "Srigufwara-Dachnipora Belt" },
    { pin: "192126", area: "Aishmuqam (Ziyarat Sharief), Pahalgam Road, Khelan, Sallar, Hiller", hub: "Aishmuqam Shrine Zone" },
    { pin: "192129", area: "Pahalgam Town, Laripora, Aru Road, Batkoot, Betab Valley, Chandanwari, Baisaran", hub: "Pahalgam Tourism Hub" },
    { pin: "192201", area: "Mattan, Martand Sun Temple, Seer Hamdan, Akura, Nanil, Brakpora, Akingam", hub: "Mattan Pilgrim Corridor" },
    { pin: "192202", area: "Achabal (Mughal Garden), Shangus, Chittergul, Nowgam, Telwani, Ranipora", hub: "Achabal Mughal Garden" },
    { pin: "192210", area: "Kokernag, Omooh, Zalangam, Soaf Shali, Bindoo, Larnoo, Daksum, Sinthan Top Base", hub: "Kokernag Spring Hub" },
    { pin: "192211", area: "Dooru Shahabad, Verinag (Origin of Jhelum), Larkipora, Kapran, Qazigund Road, Omoh", hub: "Verinag-Dooru Belt" },
    { pin: "192244", area: "Dialgam, Brakpora, Kamad, Bona Dialgam, Fatehpora, Wanpoh", hub: "Dialgam Zone" },
    { pin: "192401", area: "Srigufwara, Dailgam, Hapatnar, Salia", hub: "Srigufwara Hub" }
  ],
  "Pulwama": [
    { pin: "192301", area: "Pulwama Head Post (HPO), Murran Chowk, Chatapora, Prichoo, New Colony, Pinglena, Gangoo, Bandzoo, Inder, Karimabad, Koil, Lajeera, Malangpora, Mitrigam, Murran, Newa, Parigam Jagir, Romoh, Tahab, Waibugh", hub: "Pulwama District HQ" },
    { pin: "192121", area: "Pampore (Saffron Town), Kadlabal, Drangbal, Frestabal, Samboora, Zaffron Colony, Meej, Konibal, Ladhoo, Khrew", hub: "Pampore Saffron Capital" },
    { pin: "192122", area: "Awantipora, Islamic University (IUST), Barsoo, Jawbror, Padgampora, Kaigam", hub: "IUST University Campus" },
    { pin: "192123", area: "Tral Town, Bus Stand, Dadasara, Lurgam, Shikargah, Pastoona, Aripal, Baigund, Bargam, Batagund, Bathnoor, Bouli, Buchoo, Chattergam", hub: "Tral Sub-Division" },
    { pin: "192302", area: "Rajpora, Shadimarg, Hawal Pulwama, Qasbayar, Drabgam, Abhama, Arihal, Balpora, Berthi Pora", hub: "Rajpora Sub-Division" },
    { pin: "192305", area: "Lassipora Industrial Estate, Litter, Aglar, Achan, Babhar", hub: "Lassipora Industrial Area" },
    { pin: "192306", area: "Kakapora, Marval, Ratnipora, Lelhar, Newa, Samboora Link, Drabgam, Klampora", hub: "Kakapora Railway Hub" },
    { pin: "192307", area: "Tahab, Shairbagh, Chandgam, Wasoora", hub: "Tahab Belt" },
    { pin: "191112", area: "Abhama Pulwama, Pakherpora Border", hub: "Abhama Border Area" }
  ],
  "Kupwara": [
    { pin: "193222", area: "Kupwara Head Post (HPO), Rigipora, Drugmulla, Bohipora, Bye-pass, Zangli, Bumhama, Batergam, Batpora, Gulgam, Haihama, Halmatpora, Kalaroose, Natnusa, Panzgam, Regepora, Sulkoot, Tikker", hub: "Kupwara District HQ" },
    { pin: "193221", area: "Handwara Town, Main Chowk, Kulangam, Chotipora, Chowgal, Wadipora, Bagatpora, Braripora", hub: "Handwara Sub-Division" },
    { pin: "193223", area: "Sogam, Lolab Valley, Chandigam, Cheerkoot, Lalpora Lolab, Tekipora, Sever, Darpora", hub: "Lolab Valley Hub" },
    { pin: "193224", area: "Handwara Sub-Office, Aloosa Kupwara, Budnambal, Chowkibal, Khumriyal", hub: "Handwara Rural Belt" },
    { pin: "193225", area: "Tangdhar, Karnah, Teetwal, Chamkote, Kandi Karnah, Nachiyan, Dildar, Gabra", hub: "Border Sub-Division Karnah" },
    { pin: "193124", area: "Langate, Qalamabad, Ashpora, Mawar, Pohrupeth, Chanjmulla, Shanoo", hub: "Langate Sub-Division" },
    { pin: "193153", area: "Trehgam, Kunan Poshpora, Gulgam, Hayhama, Gugloosa, Meelyal", hub: "Trehgam Sub-Hub" },
    { pin: "193228", area: "Keran, Machil, Border Area, Dudi, Ring Payeen", hub: "Keran-Machil Border" },
    { pin: "193301", area: "Lalpora, Magam Kupwara, Warnow", hub: "Lalpora Lolab" },
    { pin: "193302", area: "Handwara / Rajwar, Wavoora, Chogal", hub: "Rajwar Belt" },
    { pin: "193303", area: "Vilgam, Tarathpora, Ramhal, Pahlipora, Amargarh", hub: "Ramhal-Vilgam Belt" }
  ],
  "Ganderbal": [
    { pin: "191201", area: "Ganderbal Head Post (HPO), Beehama, Duderhama, Saloora, Qamaria Ground, Nunar, Tawheed Chowk, Fatehpora Ganderbal, Sehpora, Arampora", hub: "Ganderbal District HQ" },
    { pin: "191202", area: "Kangan, Gund, Wangath, Preng, Cherwan, Prang, Wussan, Akhal, Hayan, Hariganwan", hub: "Kangan Sub-Division" },
    { pin: "191131", area: "Tullamulla (Kheer Bhawani Shrine), Sehpora, Kurhama, Baroosa, Dab, Wakura, Dangerpora", hub: "Tullamulla Shrine Area" },
    { pin: "191203", area: "Sonamarg, Gagangir, Tourist Reception Center, Baltal Base, Kullan, Rezan", hub: "Sonamarg Gateway" },
    { pin: "191204", area: "Manasbal, Safapora, Wakura, Batwina, Kondabal, Lar, Repora, Watlar", hub: "Manasbal Lake Belt" }
  ],
  "Bandipora": [
    { pin: "193501", area: "Bandipora Head Post (HPO), Plan, Nishat Park, Gulshan Chowk, Nadihal, Aloosa, Kaloosa, Papchan, Aragam, Quil Muqam, Onagam, Pazalpora, Mantrigam, Nusoo", hub: "Bandipora District HQ" },
    { pin: "193502", area: "Sumbal, Sonawari, Shadipora, Nesbal, Markundal, Shilvat, Wangipora, Nowgam Sumbal, Asham, Naninara", hub: "Sumbal-Sonawari Sub-Division" },
    { pin: "193503", area: "Gurez Valley, Dawar, Wanpora, Badugam, Markoot, Kanzalwan, Bagtore, Achoora", hub: "Gurez Valley Sub-Division" },
    { pin: "193504", area: "Hajin, Naidkhai, Shahgund, Madwan, Vijpara, Baharabad, Hakbara", hub: "Hajin Town Sub-Division" },
    { pin: "193505", area: "Ajas, Sadunara, SK Payeen, Bazipora, Dudwan", hub: "Ajas Belt" }
  ],
  "Kulgam": [
    { pin: "192231", area: "Kulgam Head Post (HPO), Chawalgam, Ashmuji, Bogund, Main Market, Brazloo, Mirbazar Link, Adigan Dewsar, Kilam Bazgam, Malwan, Mirhama, Nellow, Nowpora, Pahaloo", hub: "Kulgam District HQ" },
    { pin: "192232", area: "D.H. Pora, Noorabad, Aharbal Waterfall Road, Manzgam, Khull, Wattoo, Khigogipora, Noonmai, Mgufan", hub: "Noorabad Sub-Division" },
    { pin: "192233", area: "Yaripora, Kadder, Matibugh, Frisal Link, Munad Guffan, Khull, Manzgam, Nehama", hub: "Yaripora Sub-Division" },
    { pin: "192234", area: "Frisal, Bugam, Tarigam, Brazloo, Kelam, Devsar, Kund, Waltengoo", hub: "Frisal-Devsar Zone" },
    { pin: "192235", area: "Qazigund, Vessu, Nipora, Lower Munda, Nussu, Chowgund, Walnut Factory", hub: "Gateway of Kashmir" }
  ],
  "Shopian": [
    { pin: "192303", area: "Shopian Head Post (HPO), Batamaran, Gol Chakkar, Memander, Gagren, Bona Bazar, Pinjoora, Herman (Hermain), Hirapora (Heerpora), Kharawara, Nadigam, Narapora, Ramnagri", hub: "Shopian District HQ" },
    { pin: "192304", area: "Keller, Mastpora, Shadab Karewa, Dunroo, Mashwara, Kathohalan", hub: "Keller Sub-Division" },
    { pin: "192305", area: "Zainapora, Wachi, Babapora, Reban, Chitragam, Aglar Zainapora, Hef Shermal", hub: "Zainapora Sub-Division" },
    { pin: "192306", area: "Sedow, Hirpora, Mughal Road Gate, Padpawan, Saidpora, Trenz, Brithipora", hub: "Mughal Road Corridor" },
    { pin: "192124", area: "Chitragam Shopian, Reshnagri, DK Pora", hub: "Chitragam Belt" }
  ],
  "Jammu": [
    { pin: "180001", area: "Jammu City GPO, Old City, Raghunath Bazaar, Panjtirthi, Pacca Danga, City Chowk, Link Road, Peer Kho, Kanak Mandi, Shalamar Road", hub: "Jammu City Core" },
    { pin: "180002", area: "Gandhi Nagar, Gole Market, Shastri Nagar, Nai Basti, Rampura, Apsara Road, Valmiki Chowk", hub: "Gandhi Nagar Commercial" },
    { pin: "180003", area: "Satwari, Jammu Cantt, Airport Road, Belicharana, Gadigarh, Rohi Morh", hub: "Airport & Cantt Zone" },
    { pin: "180004", area: "Bakshi Nagar, Canal Road, GMC Jammu, Resham Ghar, Maheshpura, Shakti Nagar, Shiv Nagar, Sarwal", hub: "GMC Medical Zone" },
    { pin: "180005", area: "Talab Tillo, Bohri, Gole Gujral, Anand Nagar, Hazuri Bagh, Udheywala, Camp Gole Gujral", hub: "Talab Tillo Hub" },
    { pin: "180006", area: "Janipur, Bantalab, Paloura, Roop Nagar, Chinore, Muthi, Keran Jammu, Barnai Road", hub: "Janipur-Bantalab North" },
    { pin: "180007", area: "Nagrota, IIT Jammu, Jagti Township, Katal Batal, Dhok Waziran", hub: "Nagrota-IIT Zone" },
    { pin: "180008", area: "Sidhra, ASCOMS Hospital, Majeen, Narwal Bala", hub: "Sidhra Bypass" },
    { pin: "180009", area: "Bahu Fort, Qasim Nagar, Rajiv Nagar, Gorakh Nagar, Bagh-e-Bahu", hub: "Bahu Fort Area" },
    { pin: "180010", area: "Chatha, Miran Sahib Road, Bhour Camp, Hakkal", hub: "Chatha-Camp Belt" },
    { pin: "180011", area: "Sainik Colony, Chowadi, Sunjwan, Greater Kailash East", hub: "Sainik Colony South" },
    { pin: "180012", area: "Channi Himmat, Marble Market, Greater Kailash, Channi Rama, Deeli", hub: "Channi Himmat South" },
    { pin: "180015", area: "Trikuta Nagar, Rail Head Complex, Bahu Plaza, Panama Chowk, South Extension", hub: "Bahu Plaza Corporate" },
    { pin: "180016", area: "Domana, Purkhoo, Mishriwala, Barnai, Muthi Phase 2", hub: "Domana Belt" },
    { pin: "180017", area: "Narwal, Transport Nagar, Fruit Complex, Bathindi Morh", hub: "Transport Nagar" },
    { pin: "180018", area: "Marh, Gajansoo, Kanachak, Pounichak", hub: "Marh Rural Sub-Division" },
    { pin: "181101", area: "R.S. Pura, Miran Sahib, Dablehar, Suchetgarh Border, Kool Kalan, Badyal Brahmana, Kotli Shahula", hub: "R.S. Pura Sub-Division" },
    { pin: "181102", area: "R.S. Pura Town, Dablehar, Bishna Link", hub: "R.S. Pura Central" },
    { pin: "181121", area: "Bishnah, Arnia, Rehal, Deoli, Treva, Kothey, Allah, Fatwal", hub: "Bishnah Sub-Division" },
    { pin: "181201", area: "Akhnoor, Jourian, Khour, Maira Mandrian, Pargwal, Bhalwal, Dori Dager", hub: "Akhnoor Sub-Division" },
    { pin: "181205", area: "Jourian, Pallanwala, Khour Border, Chhamb Sector", hub: "Khour-Jourian Border" },
    { pin: "181206", area: "Akhnoor Town HPO, Sungal, Ambaran, Guda Pattan", hub: "Akhnoor Town HQ" }
  ],
  "Kathua": [
    { pin: "184101", area: "Kathua Town HPO, College Road, Hatli Morh, Govindsar Gate, Shaheedi Chowk, Ward No 1-21, Jarai, Changran", hub: "Kathua District HQ" },
    { pin: "184102", area: "Govindsar, Industrial Area Kathua, Logate, Nagri Parole, Airwan", hub: "Govindsar Industrial" },
    { pin: "184104", area: "Hiranagar, Chadwal, Marheen, Dayalachak, Kootah, Rajbagh Kathua, Chann Rorian", hub: "Hiranagar Sub-Division" },
    { pin: "184121", area: "Dinga Amb, Hiranagar Morh, Sallan, Kattal Brahmana", hub: "Dinga Amb Zone" },
    { pin: "184133", area: "Ghagwal border, Jatwal, Nonath Kathua", hub: "Jatwal Area" },
    { pin: "184141", area: "Hiranagar Town, Border Belt, Bobiya, Londi", hub: "Hiranagar Border Belt" },
    { pin: "184142", area: "Billawar, Phinter, Bhaddu, Kishanpur, Dewal, Mandli, Kohag", hub: "Billawar Sub-Division" },
    { pin: "184143", area: "Barwal, Chadwal, Nagri, Forlain, Kote Punnu", hub: "Barwal Belt" },
    { pin: "184151", area: "Lakhanpur (Gateway of J&K), Toll Plaza, Golden Gate, Thein Dam Base", hub: "Gateway Lakhanpur" },
    { pin: "184201", area: "Basohli Town, Sheetal Nagar, Mahanpur, Plahi, Bhoond, Dhar Mahanpur, Ranjit Sagar Dam", hub: "Basohli Sub-Division" },
    { pin: "184202", area: "Billawar Sub-Office, Phinter, Bhaddu, Tandi", hub: "Billawar Town" },
    { pin: "184203", area: "Mahanpur, Sabar, Dhar Janko, Basohli Road", hub: "Mahanpur Area" },
    { pin: "184206", area: "Bani, Sarthal, Lowang, Duggan, Sandroon", hub: "Bani Hill Sub-Division" }
  ],
  "Samba": [
    { pin: "184121", area: "Samba Town HPO, Mansar Morh, Arazi, Mandi Sangwali, Kehli Mandi, Nud, Goran, Sumb", hub: "Samba District HQ" },
    { pin: "184141", area: "Ghagwal, Jatwal, Nonath, Tapyal, Rajpura Samba, Chilyari", hub: "Ghagwal Sub-Division" },
    { pin: "181133", area: "Vijaypur, Thandi Khui, Gurha Slathia, AIIMS Vijaypur, Kolpur", hub: "Vijaypur AIIMS Hub" },
    { pin: "181141", area: "Purmandal, Utterbehni, Mandal, Birpur Link", hub: "Purmandal Religious Zone" },
    { pin: "181143", area: "Bari Brahmana, Industrial Complex, Birpur, Sarore, Tarore, Smailpur", hub: "Bari Brahmana Industrial Hub" },
    { pin: "184120", area: "Ramgarh, Swankha Shrine, Nandpur, Koulpur, Rangoor", hub: "Ramgarh Border Belt" }
  ],
  "Udhampur": [
    { pin: "182101", area: "Udhampur City HPO, Dhar Road, Gole Mela, Subash Nagar, Garhi, Sailan Talab, MH Road, Barrian, Roun Domail", hub: "Udhampur District HQ" },
    { pin: "182104", area: "Battal Ballian Industrial Area, Air Force Station Udhampur, Supply Morh", hub: "Industrial & Airforce Zone" },
    { pin: "182108", area: "Kud Hill Station, Sanasar Link, Patnitop Lower", hub: "Kud Tourist Hub" },
    { pin: "182118", area: "Tikri, Mand, Battal, Jhajjar Kotli Link", hub: "Tikri Zone" },
    { pin: "182121", area: "Chenani, Sudh Mahadev, Mantalai, Madha, Samroli", hub: "Chenani Sub-Division" },
    { pin: "182122", area: "Ramnagar Town, Kulwanta, Ghordi, Chowki, Dalsar", hub: "Ramnagar Sub-Division" },
    { pin: "182124", area: "Ramnagar Sub-Office, Majalta, Dalsar, Chowki", hub: "Ramnagar Rural" },
    { pin: "182125", area: "Majalta, Mansar Lake, Battal, Khoon, Peerah Majalta", hub: "Majalta-Mansar Belt" },
    { pin: "182126", area: "Basantgarh, Khaned, Latti, Dudu, Seoj Dhar Base", hub: "Basantgarh-Dudu Valley" },
    { pin: "182141", area: "Chenani Sub-Office, Nashri Tunnel South Portal", hub: "Chenani Tunnel Hub" }
  ],
  "Reasi": [
    { pin: "182311", area: "Reasi Town HPO, General Zorawar Singh Stadium, Gran Morh, Talwara, Bidda, Bakkal (World Highest Railway Bridge), Bagdhar, Mari, Bhagga, Sila, Salal Dam", hub: "Reasi District HQ" },
    { pin: "182301", area: "Katra Town HPO (Mata Vaishno Devi Base Camp), Panthal, Nomain, Banganga, Ardhkuwari, Bhawan", hub: "Vaishno Devi Katra Base" },
    { pin: "182312", area: "Jyotipuram, NHPC Colony, Salal Project", hub: "Jyotipuram Salal" },
    { pin: "182313", area: "Arnas, Dharmari, Judda, Kanthan", hub: "Arnas Sub-Division" },
    { pin: "182315", area: "Mahore, Chassana, Sungri, Gool Reasi, Bagga, Tuli", hub: "Mahore Sub-Division" },
    { pin: "185203", area: "Pouni, Bharakh, Ransoo (Shiv Khori Shrine Base), Kanda, Dadua", hub: "Pouni / Shiv Khori Shrine" }
  ],
  "Ramban": [
    { pin: "182144", area: "Ramban Town HPO, Maitra, Karol, Chanderkote, Baglihar Dam, Pernote, Seri, Dhalwas", hub: "Ramban District HQ" },
    { pin: "182146", area: "Banihal HPO, Nowgam, Railway Station Banihal, Chamalwas, Tethar, Nachlana, Ramsu, Khari, Mahu Mangit, Neel Valley", hub: "Banihal Railway Hub" },
    { pin: "182148", area: "Batote HPO, Patnitop, Sanasar Road, Assar Link, Nashri", hub: "Batote Hill Station" },
    { pin: "182143", area: "Batote Sub-Office, Nashri, Sanasar", hub: "Batote Sub-Division" },
    { pin: "182145", area: "Gool, Sangaldan, Dharam, Ind, Dalwah, Kohli", hub: "Gool-Sangaldan Sub-Division" },
    { pin: "182147", area: "Ramsu, Ukhral, Pogal Paristan, Senabati", hub: "Ramsu-Pogal Sub-Division" }
  ],
  "Doda": [
    { pin: "182202", area: "Doda Town HPO, Pul Doda, Bharat Road, Ghat Doda, Arnora, Beoli, Akramabad, Nagri Doda", hub: "Doda District HQ" },
    { pin: "182601", area: "Bhaderwah Town HPO, Gupt Ganga, Sartingal, Udrana, Chinta, Bhalra, Nalthi, Sungli", hub: "Bhaderwah Valley" },
    { pin: "182201", area: "Thathri, Premnagar, Phagsoo, Kahara, Chiralla, Jangalwar", hub: "Thathri Sub-Division" },
    { pin: "182203", area: "Assar, Baggar, Khellani, Marmat, Ranka", hub: "Assar Sub-Division" },
    { pin: "182205", area: "Gandoh, Bhalessa, Kilhotran, Jakyas, Chilly, Pingal, Kota", hub: "Gandoh-Bhalessa Sub-Division" },
    { pin: "182221", area: "Bhaderwah Sub-Office, Kotli, Sarna, Dandi, Thanala", hub: "Bhaderwah Rural" },
    { pin: "182222", area: "Bhaderwah University Campus, Guldanda", hub: "Bhaderwah Higher Education" }
  ],
  "Kishtwar": [
    { pin: "182204", area: "Kishtwar Town HPO, Chowgan Ground, Hidyal, Pochhal, Matta, Shalimar Kishtwar, Semna, Hullar", hub: "Kishtwar District HQ" },
    { pin: "182205", area: "Chhatroo, Mughal Maidan, Chingam, Dadpeth, Sigdi, Passerkot", hub: "Chhatroo Sub-Division" },
    { pin: "182206", area: "Marwah, Warwan, Dachhan, Sounder, Inshan, Afoti, Nowpachi, Margan Top Base", hub: "Marwah-Warwan Valley" },
    { pin: "182207", area: "Padder, Atholi, Gulabgarh, Machail Mata Base, Kirthai, Massu", hub: "Padder / Machail Mata" },
    { pin: "182132", area: "Drabshalla, Kandni, Bunjwah, Patnazi", hub: "Drabshalla Belt" }
  ],
  "Rajouri": [
    { pin: "185131", area: "Rajouri Town HPO, Gujjar Mandi, BGSBU Campus, Jawahar Nagar, Dhanore, Salani, Panja Chowk, Tariq Bridge", hub: "Rajouri District HQ" },
    { pin: "185132", area: "Thannamandi, Dhera Ki Gali, Shahdara Sharief Shrine, Manyal, Plangarh, Azmatabad", hub: "Thannamandi Shrine Zone" },
    { pin: "185135", area: "Kotranka (Kandi), Budhal, Samote, Peeri, Jaglanoo, Hubbi", hub: "Kotranka-Budhal Sub-Division" },
    { pin: "185151", area: "Nowshera HPO, Nonial, Seri, Qila Darhal, Lam, Jhangar", hub: "Nowshera Border Sub-Division" },
    { pin: "185153", area: "Sunderbani, Siot, Bhambla, Kangri, Hathal, Tanda", hub: "Sunderbani Sub-Division" },
    { pin: "185201", area: "Nowshera Sub-Office, Dandesar, Muradpur", hub: "Nowshera Rural" },
    { pin: "185202", area: "Kalakote, Mogla, Metka, Solki, Teryath, Khwas, Dali", hub: "Kalakote Coal Mines & Sub-Division" },
    { pin: "185211", area: "Sunderbani Sub-Office, Beripattan, Channi Prat", hub: "Sunderbani Rural" },
    { pin: "185212", area: "Manjakote, Gambhir Mughlan, Galuthi, Hayatpura, Ghambir Brahamana", hub: "Manjakote Sub-Division" },
    { pin: "185233", area: "Budhal Sub-Office, Kewal, Gunda, Phalni", hub: "Budhal Belt" }
  ],
  "Poonch": [
    { pin: "185101", area: "Poonch City HPO, Qila Market, Parade Ground, Chandak, Kanuyar, Degwar, Ajote, Nangali Sahib, Gulpur", hub: "Poonch Border District HQ" },
    { pin: "185102", area: "Mandi, Loran, Saujiyan, Azamabad, Sathra, Rajpura Mandi, Plera", hub: "Mandi Sub-Division" },
    { pin: "185111", area: "Mendhar Town HPO, Harni, Ari, Mankote, Balakote, Dharana, Gohlad, Chhungan", hub: "Mendhar Sub-Division" },
    { pin: "185121", area: "Surankote HPO, Bufliaz, Poshana, Bafliaz Mughal Road, Sanai, Draba, Marhote, Fazlabad, Mastandhara", hub: "Surankote Sub-Division" },
    { pin: "185211", area: "Mendhar Sub-Office, Dhargloon, Uchhad, Kasblari", hub: "Mendhar Rural Belt" }
  ]
};

// Flattened lookup for rapid PIN recognition across all 20 districts
const KASHMIR_PINCODES = {};
Object.keys(JK_DISTRICT_PIN_AREAS).forEach(dist => {
  JK_DISTRICT_PIN_AREAS[dist].forEach(item => {
    KASHMIR_PINCODES[item.pin] = {
      town: item.area.split(',')[0].trim(),
      fullArea: item.area,
      district: dist,
      hub: item.hub,
      express: true
    };
  });
});

function handleKashmirPincodeLookup(pinVal) {
  const pin = String(pinVal || '').trim();
  const badgeEl = document.getElementById('pinVerifiedBadge');
  if (badgeEl) badgeEl.style.display = 'none';
  if (pin.length !== 6) return;
}

function getCleanCheckoutTownLabel(rawCity, pin) {
  const cleanPin = String(pin || '').replace(/[^0-9]/g, '');
  if (cleanPin === '193121') return 'Pattan';
  if (cleanPin === '193201' || cleanPin === '193202') return 'Sopore';
  return String(rawCity || 'Pattan').split('(')[0].trim() || 'Pattan';
}

function selectCheckoutAddressType(type) {
  const hidden = document.getElementById('orderAddressType');
  if (hidden) hidden.value = type || 'Home';
  document.querySelectorAll('.jk-ck-addr-type-pill').forEach(btn => {
    btn.classList.toggle('is-selected', btn.getAttribute('data-type') === (type || 'Home'));
  });
}

function getComposedCheckoutAddressLine() {
  const house = (document.getElementById('orderAddress')?.value || '').trim();
  const area = (document.getElementById('orderArea')?.value || '').trim();
  const landmark = (document.getElementById('orderLandmark')?.value || '').trim();
  return [house, area, landmark].filter(Boolean).join(', ');
}

function isValidPincodeForDistrict(districtVal, pin) {
  const cleanPin = String(pin || '').replace(/[^0-9]/g, '');
  if (!/^\d{6}$/.test(cleanPin)) return false;

  const raw = String(districtVal || '').split('(')[0].trim().toLowerCase();
  if (!raw || raw.includes('other')) {
    return cleanPin.startsWith('18') || cleanPin.startsWith('19');
  }

  // Exact Pattan & Sopore zones
  if (raw === 'pattan') return cleanPin === '193121';
  if (raw === 'sopore') return cleanPin === '193201' || cleanPin === '193202';

  // Baramulla district includes Baramulla, Pattan (193121), and Sopore (193201/193202)
  if (raw === 'baramulla') {
    const baramullaPins = new Set([
      '193101', '193103', '193108', '193109', '193121', '193122', '193123',
      '193129', '193141', '193161', '193201', '193202', '193301', '193303',
      '193401', '193402', '193403', '193404'
    ]);
    return baramullaPins.has(cleanPin);
  }

  // Srinagar range 190001-190025
  if (raw === 'srinagar') {
    const n = parseInt(cleanPin, 10);
    if (n >= 190001 && n <= 190025) return true;
  }

  const rates = (typeof DEFAULT_JK_DISTRICT_RATES !== 'undefined') ? DEFAULT_JK_DISTRICT_RATES : {};
  for (const key in rates) {
    if (key.toLowerCase() === raw || (rates[key].name || '').toLowerCase().includes(raw)) {
      const list = String(rates[key].pins || '').split(',').map(p => p.trim()).filter(Boolean);
      if (list.includes(cleanPin)) return true;
    }
  }

  if (typeof JK_DISTRICT_PIN_AREAS !== 'undefined') {
    for (const key in JK_DISTRICT_PIN_AREAS) {
      if (key.toLowerCase() === raw) {
        if (JK_DISTRICT_PIN_AREAS[key].some(item => item.pin === cleanPin)) return true;
      }
    }
  }

  return false;
}

function validateDistrictPincodeMatch(showOnIncomplete) {
  const citySelect = document.getElementById('orderCity');
  const pinInput = document.getElementById('orderPin');
  const errEl = document.getElementById('errOrderPin');
  if (!pinInput) return true;

  const districtVal = citySelect ? citySelect.value : 'Pattan';
  const cleanDistLabel = String(districtVal || 'selected district').split('(')[0].trim();
  const cleanPin = pinInput.value.trim().replace(/[^0-9]/g, '');

  if (cleanPin.length < 6) {
    if (showOnIncomplete) {
      if (errEl) errEl.textContent = `Please enter a valid 6-digit pincode for ${cleanDistLabel}`;
      setCheckoutFieldError('orderPin', 'errOrderPin', true);
      return false;
    }
    setCheckoutFieldError('orderPin', 'errOrderPin', false);
    return false;
  }

  if (!isValidPincodeForDistrict(districtVal, cleanPin)) {
    if (errEl) errEl.textContent = `Please enter a valid pincode for ${cleanDistLabel}`;
    setCheckoutFieldError('orderPin', 'errOrderPin', true);
    return false;
  }

  setCheckoutFieldError('orderPin', 'errOrderPin', false);
  return true;
}

// ============================================================================
// INTERACTIVE DISTRICT & PIN CODE POPUP ENGINE
// Pops up all towns & PIN codes under any chosen district with exact rates
// ============================================================================
let currentPickerDistrict = 'Srinagar';

function openDistrictPincodeSelectorModal(targetDistrict) {
  const modal = document.getElementById('districtPincodePickerModal');
  if (!modal) return;

  // Determine district to show: parameter or currently selected in checkout dropdown
  if (targetDistrict && JK_DISTRICT_PIN_AREAS[targetDistrict]) {
    currentPickerDistrict = targetDistrict;
  } else {
    const citySelect = document.getElementById('orderCity');
    if (citySelect && citySelect.value) {
      const val = citySelect.value;
      for (const dKey in JK_DISTRICT_PIN_AREAS) {
        if (val.toLowerCase().includes(dKey.toLowerCase())) {
          currentPickerDistrict = dKey;
          break;
        }
      }
    }
  }

  if (!JK_DISTRICT_PIN_AREAS[currentPickerDistrict]) {
    currentPickerDistrict = 'Baramulla';
  }

  // Clear search input
  const searchInput = document.getElementById('pickerAreaSearchInput');
  if (searchInput) {
    searchInput.value = '';
    setTimeout(() => { try { searchInput.focus(); } catch(e) {} }, 100);
  }

  renderPickerDistrictPills();
  renderPickerRateBanner();
  renderPickerAreasList();

  modal.classList.add('active');
  modal.style.display = 'flex';
}

function closeDistrictPincodeSelectorModal() {
  const modal = document.getElementById('districtPincodePickerModal');
  if (modal) {
    modal.classList.remove('active');
    modal.style.display = 'none';
  }
}

function selectPickerDistrict(distName) {
  currentPickerDistrict = distName;
  const searchInput = document.getElementById('pickerAreaSearchInput');
  if (searchInput) searchInput.value = '';

  renderPickerDistrictPills();
  renderPickerRateBanner();
  renderPickerAreasList();
}

function renderPickerDistrictPills() {
  const pillsContainer = document.getElementById('pickerDistrictPills');
  if (!pillsContainer) return;

  const districts = Object.keys(JK_DISTRICT_PIN_AREAS);
  let html = '';
  districts.forEach(d => {
    const isActive = (d.toLowerCase() === currentPickerDistrict.toLowerCase());
    const count = (JK_DISTRICT_PIN_AREAS[d] || []).length;
    html += `
      <button type="button" onclick="selectPickerDistrict('${d}')" 
              style="padding: 6px 13px; font-size: 12px; font-weight: 800; border-radius: 20px; cursor: pointer; border: 1.5px solid ${isActive ? '#2563eb' : '#cbd5e1'}; background: ${isActive ? '#2563eb' : 'white'}; color: ${isActive ? 'white' : '#475569'}; box-shadow: ${isActive ? '0 2px 6px rgba(37,99,235,0.3)' : 'none'}; display: inline-flex; align-items: center; gap: 5px; flex-shrink: 0; transition: all 0.15s;">
        <span>${d}</span>
        <span style="font-size: 10px; opacity: 0.85; background: ${isActive ? 'rgba(255,255,255,0.25)' : '#f1f5f9'}; padding: 1px 5px; border-radius: 10px;">${count}</span>
      </button>
    `;
  });
  pillsContainer.innerHTML = html;
}

function renderPickerRateBanner() {
  const banner = document.getElementById('pickerRateBanner');
  if (!banner) return;

  const rates = (typeof getStoreDistrictRates === 'function') ? getStoreDistrictRates() : DEFAULT_JK_DISTRICT_RATES;
  let distRate = rates[currentPickerDistrict] || { deliveryFee: 40, codFee: 0, isFree: false };

  const isFree = Boolean(distRate.isFree || distRate.deliveryFee === 0);
  const deliveryText = isFree ? '<span style="color:#16a34a; font-weight:900;"><i class="fa-solid fa-gift"></i> FREE (₹0 Delivery)</span>' : `<span style="font-weight:800; color:#b45309;">₹${distRate.deliveryFee} Delivery</span>`;
  const codText = (Number(distRate.codFee) > 0) ? `<span style="font-weight:800; color:#2563eb;">₹${distRate.codFee} COD Fee</span>` : '<span style="color:#16a34a; font-weight:800;">FREE (₹0 COD Fee)</span>';

  banner.innerHTML = `
    <div>
      📍 Showing all <strong>${currentPickerDistrict} District</strong> PIN Codes &amp; Areas:
    </div>
    <div style="display: flex; gap: 8px; align-items: center;">
      <span style="background: white; border: 1px solid #86efac; padding: 2px 8px; border-radius: 6px;">${deliveryText}</span>
      <span style="background: white; border: 1px solid #bfdbfe; padding: 2px 8px; border-radius: 6px;">${codText}</span>
    </div>
  `;
}

function renderPickerAreasList(filteredItems) {
  const container = document.getElementById('pickerAreasListContainer');
  if (!container) return;

  const items = filteredItems || (JK_DISTRICT_PIN_AREAS[currentPickerDistrict] || []);
  if (!items || items.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 36px 16px; color: #64748b;">
        <i class="fa-solid fa-map-location-dot" style="font-size: 32px; color: #cbd5e1; margin-bottom: 8px; display: block;"></i>
        <div style="font-size: 14px; font-weight: 700;">No areas matched your search.</div>
        <div style="font-size: 12px; margin-top: 4px;">Try searching another village, landmark or 6-digit PIN.</div>
      </div>
    `;
    return;
  }

  const rates = (typeof getStoreDistrictRates === 'function') ? getStoreDistrictRates() : DEFAULT_JK_DISTRICT_RATES;
  let distRate = rates[currentPickerDistrict] || { deliveryFee: 40, codFee: 0, isFree: false };
  const isFree = Boolean(distRate.isFree || distRate.deliveryFee === 0);

  let html = '<div style="display: flex; flex-direction: column; gap: 8px;">';
  items.forEach(item => {
    const safeDistrict = item.district || currentPickerDistrict;
    const safeEscapedArea = (item.area || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
    const placesArray = (item.area || '').split(',');
    const mainPlace = placesArray[0].trim();
    const otherPlaces = placesArray.slice(1).join(', ').trim();

    html += `
      <div onclick="selectPincodeFromPicker('${item.pin}', '${safeEscapedArea}', '${safeDistrict}')"
           style="background: white; border: 1.5px solid #e2e8f0; border-radius: 10px; padding: 11px 14px; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 12px; transition: all 0.18s; box-shadow: 0 1px 3px rgba(0,0,0,0.03);"
           onmouseover="this.style.borderColor='#2563eb'; this.style.background='#f0fdf4';"
           onmouseout="this.style.borderColor='#e2e8f0'; this.style.background='white';">
        <div style="display: flex; align-items: flex-start; gap: 12px;">
          <div style="background: #eff6ff; border: 1.5px solid #bfdbfe; color: #1e40af; font-family: monospace; font-size: 14px; font-weight: 900; padding: 6px 9px; border-radius: 8px; text-align: center; letter-spacing: 0.5px;">
            ${item.pin}
          </div>
          <div>
            <div style="font-weight: 800; font-size: 13.5px; color: #0f172a;">
              ${mainPlace}
              <span style="font-size: 10.5px; font-weight: 700; color: #64748b; background: #f1f5f9; padding: 1px 6px; border-radius: 4px; margin-left: 6px;">${item.hub || safeDistrict}</span>
            </div>
            ${otherPlaces ? `<div style="font-size: 11.5px; color: #64748b; margin-top: 2px; line-height: 1.35;">${otherPlaces}</div>` : ''}
          </div>
        </div>

        <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px; flex-shrink: 0;">
          <span style="font-size: 11px; font-weight: 800; color: ${isFree ? '#16a34a' : '#b45309'}; background: ${isFree ? '#dcfce7' : '#fef3c7'}; padding: 3px 8px; border-radius: 6px;">
            ${isFree ? 'FREE Delivery' : '₹' + distRate.deliveryFee}
          </span>
          <span style="font-size: 11px; font-weight: 700; color: #2563eb; display: flex; align-items: center; gap: 3px;">
            Select <i class="fa-solid fa-arrow-right" style="font-size: 10px;"></i>
          </span>
        </div>
      </div>
    `;
  });
  html += '</div>';

  container.innerHTML = html;
}

function filterPickerAreasList() {
  const input = document.getElementById('pickerAreaSearchInput');
  if (!input) return;

  const query = input.value.toLowerCase().trim();
  if (!query) {
    renderPickerAreasList();
    return;
  }

  // Search within current district first
  let matches = (JK_DISTRICT_PIN_AREAS[currentPickerDistrict] || []).filter(item => {
    return item.pin.includes(query) || item.area.toLowerCase().includes(query) || (item.hub && item.hub.toLowerCase().includes(query));
  });

  // If no match in current district, search across ALL districts
  if (matches.length === 0) {
    const globalMatches = [];
    Object.keys(JK_DISTRICT_PIN_AREAS).forEach(dist => {
      JK_DISTRICT_PIN_AREAS[dist].forEach(item => {
        if (item.pin.includes(query) || item.area.toLowerCase().includes(query) || (item.hub && item.hub.toLowerCase().includes(query)) || dist.toLowerCase().includes(query)) {
          globalMatches.push(Object.assign({}, item, { district: dist }));
        }
      });
    });
    matches = globalMatches;
  }

  renderPickerAreasList(matches);
}

function selectPincodeFromPicker(pin, areaName, districtName) {
  const pinInput = document.getElementById('orderPin');
  if (pinInput) {
    pinInput.value = pin;
  }

  const citySelect = document.getElementById('orderCity');
  if (citySelect && districtName) {
    for (let i = 0; i < citySelect.options.length; i++) {
      if (citySelect.options[i].value === districtName || citySelect.options[i].text.toLowerCase().includes(districtName.toLowerCase())) {
        citySelect.selectedIndex = i;
        break;
      }
    }
  }

  // Pre-fill village name in address if empty
  const addrInput = document.getElementById('orderAddress');
  if (addrInput && !addrInput.value.trim() && areaName) {
    const mainPlace = areaName.split(',')[0].trim();
    addrInput.value = mainPlace;
  }

  handleKashmirPincodeLookup(pin);
  renderCheckoutQuickTownPills(districtName);
  updateCheckoutInvoiceTotals();
  closeDistrictPincodeSelectorModal();

  // Update helper banner in checkout form
  const hintEl = document.getElementById('districtPincodeQuickHint');
  const hintTextEl = document.getElementById('districtPincodeQuickHintText');
  if (hintEl && hintTextEl) {
    hintEl.style.display = 'flex';
    hintTextEl.innerHTML = `📍 Area: <strong>${areaName.split(',')[0]}</strong> (PIN: <strong>${pin}</strong>)`;
    hintEl.onclick = function() {
      openDistrictPincodeSelectorModal(districtName);
    };
  }

  if (typeof showToast === 'function') {
    showToast(`✅ Selected: ${areaName.split(',')[0]} (PIN: ${pin})`);
  }
}

function handleCheckoutDistrictChange(selectedDistrictVal) {
  let distName = 'Pattan';
  for (const dKey in JK_DISTRICT_PIN_AREAS) {
    if (selectedDistrictVal && selectedDistrictVal.toLowerCase().includes(dKey.toLowerCase())) {
      distName = dKey;
      break;
    }
  }

  // Sync zone radio pills if present
  document.querySelectorAll('.jk-ck-zone-pill').forEach(btn => {
    const z = btn.getAttribute('data-zone');
    const isMatch = (z === distName) || (z === 'Other' && !['Pattan', 'Sopore', 'Baramulla'].includes(distName));
    btn.classList.toggle('is-selected', isMatch);
  });

  // Sync default PIN when switching between Pattan, Sopore, Baramulla
  const pinInput = document.getElementById('orderPin');
  if (pinInput) {
    const curPin = pinInput.value.trim();
    const defaultPins = { 'Pattan': '193121', 'Sopore': '193201', 'Baramulla': '193101' };
    if (defaultPins[distName] && (!curPin || ['193121', '193201', '193101'].includes(curPin))) {
      pinInput.value = defaultPins[distName];
    }
    if (typeof validateDistrictPincodeMatch === 'function') {
      validateDistrictPincodeMatch(false);
    }
  }

  updateCheckoutInvoiceTotals();
}

function selectCheckoutZonePill(zoneName) {
  const citySelect = document.getElementById('orderCity');
  const pinInput = document.getElementById('orderPin');
  if (zoneName === 'Other') {
    if (citySelect && ['Pattan', 'Sopore', 'Baramulla'].includes(citySelect.value)) {
      citySelect.value = 'Srinagar';
    }
    if (pinInput && ['193121', '193201', '193101'].includes(pinInput.value.trim())) {
      pinInput.value = '';
    }
    handleCheckoutDistrictChange(citySelect ? citySelect.value : 'Srinagar');
    if (citySelect) citySelect.focus();
    return;
  }
  if (citySelect) {
    citySelect.value = zoneName;
  }
  const zoneDefaultPins = { 'Pattan': '193121', 'Sopore': '193201', 'Baramulla': '193101' };
  if (pinInput && zoneDefaultPins[zoneName]) {
    pinInput.value = zoneDefaultPins[zoneName];
  }
  handleCheckoutDistrictChange(zoneName);
}

// Renders clickable pills for top towns/villages in the selected district right inside the form
function renderCheckoutQuickTownPills(targetDistrict) {
  const container = document.getElementById('quickDistrictTownPills');
  if (!container) return;

  const citySelect = document.getElementById('orderCity');
  let dist = targetDistrict || (citySelect ? citySelect.value : 'Baramulla');
  
  let matchedKey = 'Baramulla';
  for (const dKey in JK_DISTRICT_PIN_AREAS) {
    if (dist.toLowerCase().includes(dKey.toLowerCase())) {
      matchedKey = dKey;
      break;
    }
  }

  const items = JK_DISTRICT_PIN_AREAS[matchedKey] || [];
  if (items.length === 0) {
    container.style.display = 'none';
    return;
  }

  container.style.display = 'block';
  let pillsHtml = `
    <div style="font-size: 11px; font-weight: 700; color: #475569; margin-bottom: 5px; display: flex; align-items: center; justify-content: space-between;">
      <span><i class="fa-solid fa-location-dot" style="color: #2563eb;"></i> Quick Select Village / Area in <strong>${matchedKey}</strong>:</span>
      <span onclick="openDistrictPincodeSelectorModal('${matchedKey}')" style="color: #2563eb; cursor: pointer; text-decoration: underline; font-size: 10.5px; font-weight: 800;">View all ${items.length} ▾</span>
    </div>
    <div style="display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; -webkit-overflow-scrolling: touch; scrollbar-width: none;">
  `;

  // Display top towns as quick 1-tap pills
  items.slice(0, 8).forEach(item => {
    const mainTown = item.area.split(',')[0].trim();
    const safeEscapedArea = (item.area || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
    pillsHtml += `
      <button type="button" onclick="selectPincodeFromPicker('${item.pin}', '${safeEscapedArea}', '${matchedKey}')" 
              style="padding: 4px 9px; font-size: 11px; font-weight: 700; background: #eff6ff; border: 1.2px solid #93c5fd; color: #1e40af; border-radius: 16px; cursor: pointer; white-space: nowrap; flex-shrink: 0; display: inline-flex; align-items: center; gap: 4px; transition: all 0.15s;"
              onmouseover="this.style.background='#2563eb'; this.style.color='white';"
              onmouseout="this.style.background='#eff6ff'; this.style.color='#1e40af';">
        <span>${mainTown}</span>
        <span style="font-size: 10px; opacity: 0.85; font-family: monospace;">(${item.pin})</span>
      </button>
    `;
  });

  if (items.length > 8) {
    pillsHtml += `
      <button type="button" onclick="openDistrictPincodeSelectorModal('${matchedKey}')" 
              style="padding: 4px 9px; font-size: 11px; font-weight: 800; background: #f8fafc; border: 1.2px dashed #64748b; color: #334155; border-radius: 16px; cursor: pointer; white-space: nowrap; flex-shrink: 0;">
        + More Areas (${items.length - 8}) ▾
      </button>
    `;
  }

  pillsHtml += `</div>`;
  container.innerHTML = pillsHtml;
}

// Populates HTML5 datalist for instant native suggestions as student types
function populatePincodeDatalist() {
  let datalist = document.getElementById('orderPinDatalist');
  if (!datalist) {
    datalist = document.createElement('datalist');
    datalist.id = 'orderPinDatalist';
    document.body.appendChild(datalist);
  }
  
  const pinInput = document.getElementById('orderPin');
  if (pinInput && !pinInput.getAttribute('list')) {
    pinInput.setAttribute('list', 'orderPinDatalist');
  }

  let optionsHtml = '';
  Object.keys(JK_DISTRICT_PIN_AREAS).forEach(dist => {
    (JK_DISTRICT_PIN_AREAS[dist] || []).forEach(item => {
      const mainTown = item.area.split(',')[0].trim();
      optionsHtml += `<option value="${item.pin}">${mainTown} (${dist}) - PIN ${item.pin}</option>`;
    });
  });
  datalist.innerHTML = optionsHtml;
}

// Smart village/area detector from address input
function checkAddressForKashmirArea(addressText) {
  if (!addressText || addressText.length < 3) return;
  const lower = addressText.toLowerCase();

  for (const dist in JK_DISTRICT_PIN_AREAS) {
    const items = JK_DISTRICT_PIN_AREAS[dist];
    for (const item of items) {
      const places = item.area.toLowerCase().split(',').map(p => p.trim());
      for (const place of places) {
        if (place.length >= 4 && lower.includes(place)) {
          const hintEl = document.getElementById('districtPincodeQuickHint');
          const hintTextEl = document.getElementById('districtPincodeQuickHintText');
          if (hintEl && hintTextEl) {
            hintEl.style.display = 'flex';
            hintTextEl.innerHTML = `📍 Detected: <strong>${place.toUpperCase()}</strong> (PIN: <strong>${item.pin}</strong>, ${dist}). Tap to apply.`;
            hintEl.onclick = function() {
              selectPincodeFromPicker(item.pin, item.area, dist);
            };
          }
          return;
        }
      }
    }
  }
}

// Dynamic Seller Price & MRP Override System (Zero-Latency Local + Real-Time Firestore Sync)
function getCustomPrice(productName, defaultPrice) {
  try {
    const raw = localStorage.getItem('jk_custom_prices');
    if (raw) {
      const overrides = JSON.parse(raw);
      if (overrides) {
        if (overrides[productName] !== undefined && overrides[productName] !== null) {
          const val = Number(overrides[productName]);
          if (!isNaN(val) && val > 0) return val;
        }
        const cleanName = String(productName).trim().toLowerCase();
        const key = Object.keys(overrides).find(k => k.trim().toLowerCase() === cleanName);
        if (key && overrides[key] !== undefined && overrides[key] !== null) {
          const val = Number(overrides[key]);
          if (!isNaN(val) && val > 0) return val;
        }
      }
    }
  } catch(e) {}
  return defaultPrice;
}

function getCustomMrp(productName, defaultMrp) {
  try {
    const raw = localStorage.getItem('jk_custom_mrps');
    if (raw) {
      const overrides = JSON.parse(raw);
      if (overrides) {
        if (overrides[productName] !== undefined && overrides[productName] !== null) {
          const val = Number(overrides[productName]);
          if (!isNaN(val) && val > 0) return val;
        }
        const cleanName = String(productName).trim().toLowerCase();
        const key = Object.keys(overrides).find(k => k.trim().toLowerCase() === cleanName);
        if (key && overrides[key] !== undefined && overrides[key] !== null) {
          const val = Number(overrides[key]);
          if (!isNaN(val) && val > 0) return val;
        }
      }
    }
  } catch(e) {}
  return defaultMrp;
}

function applyLivePriceAndMrpOverrides(incomingPrices, incomingMrps, preferIncoming) {
  try {
    if (!incomingPrices) incomingPrices = {};
    if (!incomingMrps) incomingMrps = {};

    // 1. Read existing overrides to guarantee previously saved prices are NEVER lost or reset
    let existingPrices = {};
    let existingMrps = {};
    try {
      existingPrices = JSON.parse(localStorage.getItem('jk_custom_prices') || '{}');
      existingMrps = JSON.parse(localStorage.getItem('jk_custom_mrps') || '{}');
    } catch(e) {}

    // Baseline incoming defaults overridden by explicit user-saved prices in localStorage
    const priceMap = preferIncoming
      ? { ...existingPrices, ...incomingPrices }
      : { ...incomingPrices, ...existingPrices };
    const mrpMap = preferIncoming
      ? { ...existingMrps, ...incomingMrps }
      : { ...incomingMrps, ...existingMrps };

    // Persist full merged map so prices are preserved permanently across all page refreshes
    try {
      localStorage.setItem('jk_custom_prices', JSON.stringify(priceMap));
      localStorage.setItem('jk_custom_mrps', JSON.stringify(mrpMap));
    } catch(e) {}


    // 2. Sync into PRODUCT_CATALOG
    if (typeof PRODUCT_CATALOG !== 'undefined') {
      Object.keys(priceMap).forEach(pName => {
        const catKey = Object.keys(PRODUCT_CATALOG).find(k => k.toLowerCase() === pName.toLowerCase());
        if (catKey && PRODUCT_CATALOG[catKey]) {
          PRODUCT_CATALOG[catKey].price = Number(priceMap[pName]);
        }
      });
      Object.keys(mrpMap).forEach(pName => {
        const catKey = Object.keys(PRODUCT_CATALOG).find(k => k.toLowerCase() === pName.toLowerCase());
        if (catKey && PRODUCT_CATALOG[catKey]) {
          PRODUCT_CATALOG[catKey].mrp = Number(mrpMap[pName]);
        }
      });
    }

    // 3. Sync into BOOK_CATALOG_DATA
    if (typeof BOOK_CATALOG_DATA !== 'undefined' && Array.isArray(BOOK_CATALOG_DATA)) {
      BOOK_CATALOG_DATA.forEach(b => {
        const pKey = Object.keys(priceMap).find(k => k.toLowerCase() === b.name.toLowerCase());
        if (pKey) b.price = Number(priceMap[pKey]);
        const mKey = Object.keys(mrpMap).find(k => k.toLowerCase() === b.name.toLowerCase());
        if (mKey) b.mrp = Number(mrpMap[mKey]);
      });
    }

    // 4. Sync into CUSTOM_PRODUCTS
    if (typeof CUSTOM_PRODUCTS !== 'undefined' && Array.isArray(CUSTOM_PRODUCTS)) {
      let changed = false;
      CUSTOM_PRODUCTS.forEach(cp => {
        const pName = cp.name || cp.title;
        if (!pName) return;
        const pKey = Object.keys(priceMap).find(k => k.toLowerCase() === pName.toLowerCase());
        if (pKey && cp.price !== Number(priceMap[pKey])) {
          cp.price = Number(priceMap[pKey]);
          changed = true;
        }
        const mKey = Object.keys(mrpMap).find(k => k.toLowerCase() === pName.toLowerCase());
        if (mKey && cp.mrp !== Number(mrpMap[mKey])) {
          cp.mrp = Number(mrpMap[mKey]);
          changed = true;
        }
      });
      if (changed) {
        try {
          localStorage.setItem('jk_uploaded_catalog', JSON.stringify(CUSTOM_PRODUCTS));
        } catch(e) {}
      }
    }

    // 5. Update dynamic grid if rendered
    if (typeof renderDynamicStoreProducts === 'function') {
      renderDynamicStoreProducts();
    }

    // 6. Sync DOM product cards across the page
    const cards = document.querySelectorAll('.product-card, .book-product-card');
    cards.forEach(card => {
      const titleEl = card.querySelector('.product-title');
      if (!titleEl) return;
      const title = titleEl.textContent.trim();

      const matchedPriceKey = Object.keys(priceMap).find(k => k.toLowerCase() === title.toLowerCase());
      const matchedMrpKey = Object.keys(mrpMap).find(k => k.toLowerCase() === title.toLowerCase());

      if (matchedPriceKey || matchedMrpKey) {
        const newPrice = matchedPriceKey ? Number(priceMap[matchedPriceKey]) : null;
        const newMrp = matchedMrpKey ? Number(mrpMap[matchedMrpKey]) : null;

        // Price text
        const priceEl = card.querySelector('.product-price');
        if (priceEl && newPrice !== null && !isNaN(newPrice)) {
          priceEl.textContent = '₹' + newPrice;
        }
        const currentPrice = (newPrice !== null && !isNaN(newPrice)) ? newPrice : (priceEl ? parseInt(priceEl.textContent.replace(/[^0-9]/g, '')) : 0);

        // MRP text
        const mrpEl = card.querySelector('span[style*="line-through"]');
        if (mrpEl && newMrp !== null && !isNaN(newMrp)) {
          mrpEl.textContent = '₹' + newMrp;
        }
        const currentMrp = (newMrp !== null && !isNaN(newMrp)) ? newMrp : (mrpEl ? parseInt(mrpEl.textContent.replace(/[^0-9]/g, '')) : 0);

        // Discount badge
        const discountSpan = card.querySelector('span[style*="10b981"]');
        if (discountSpan && currentMrp > currentPrice && currentPrice > 0) {
          const disc = Math.round(((currentMrp - currentPrice) / currentMrp) * 100);
          discountSpan.textContent = `Save ${disc}% Today`;
        }

        // Button onclick updates
        if (newPrice !== null && !isNaN(newPrice)) {
          const buyBtn = card.querySelector('.buy-btn');
          if (buyBtn) {
            const oc = buyBtn.getAttribute('onclick') || '';
            buyBtn.setAttribute('onclick', oc.replace(/,\s*\d+\s*,/, `, ${newPrice},`));
          }
          const cartBtn = card.querySelector('.btn-icon[title="Add to Cart"]');
          if (cartBtn) {
            const oc = cartBtn.getAttribute('onclick') || '';
            cartBtn.setAttribute('onclick', oc.replace(/,\s*\d+\s*,/, `, ${newPrice},`));
          }
          const waBtn = card.querySelector('.btn-whatsapp-direct');
          if (waBtn) {
            const oc = waBtn.getAttribute('onclick') || '';
            waBtn.setAttribute('onclick', oc.replace(/,\s*\d+\s*\)/, `, ${newPrice})`));
          }
        }
      }
    });

    // 7. Sync Shoppable Reels prices
    if (typeof syncShoppableReelsPrices === 'function') {
      syncShoppableReelsPrices();
    }
  } catch(e) {
    console.warn("Could not apply live price/MRP overrides to storefront:", e);
  }
}

async function syncPricesFromJsonFile() {
  if (window._jkFirestorePricesLoaded) return;
  try {
    const res = await fetch('prices.json?t=' + Date.now(), { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && (data.prices || data.mrps)) {
        applyLivePriceAndMrpOverrides(data.prices || {}, data.mrps || {}, false);
      }
    }
  } catch(e) {
    // Offline or file system mode fallback
  }
}

const JK_CATALOG_SYNC_VERSION = '2026-12-04-v2';
(function resetStaleLocalPriceCacheOnce() {
  try {
    if (localStorage.getItem('jk_catalog_sync_version') !== JK_CATALOG_SYNC_VERSION) {
      localStorage.removeItem('jk_custom_prices');
      localStorage.removeItem('jk_custom_mrps');
      localStorage.removeItem('jk_published_catalog_v1');
      localStorage.removeItem('jk_stock_overrides');
      localStorage.removeItem('jk_district_rates');
      localStorage.setItem('jk_catalog_sync_version', JK_CATALOG_SYNC_VERSION);
    }
  } catch(e) {}
})();

function applyCustomPricesToStorefront() {
  try {
    const rawPrices = localStorage.getItem('jk_custom_prices');
    const rawMrps = localStorage.getItem('jk_custom_mrps');
    const priceMap = rawPrices ? JSON.parse(rawPrices) : {};
    const mrpMap = rawMrps ? JSON.parse(rawMrps) : {};
    applyLivePriceAndMrpOverrides(priceMap, mrpMap);
  } catch(e) {}
  // Also fetch any zero-code price modifications from prices.json
  syncPricesFromJsonFile();
}

// District & PIN Code Delivery and COD Rates (All 20 J&K Districts)
const DEFAULT_JK_DISTRICT_RATES = {
  // Kashmir Division (10 Districts)
  "Pattan": { name: "Pattan", division: "Kashmir", deliveryFee: 0, codFee: 0, isFree: true, pins: "193121" },
  "Sopore": { name: "Sopore", division: "Kashmir", deliveryFee: 50, codFee: 0, isFree: false, pins: "193201, 193202" },
  "Baramulla": { name: "Baramulla", division: "Kashmir", deliveryFee: 70, codFee: 0, isFree: false, pins: "193101, 193103, 193108, 193109, 193122, 193123, 193129, 193141, 193161, 193301, 193303, 193401, 193402, 193403, 193404" },
  "Srinagar": { name: "Srinagar", division: "Kashmir", deliveryFee: 40, codFee: 0, isFree: false, pins: "190001, 190002, 190003, 190004, 190005, 190006, 190007, 190008, 190009, 190010, 190011, 190012, 190014, 190015, 190017, 190018, 190019, 190020, 190021, 190023, 190024, 190025" },
  "Budgam": { name: "Budgam", division: "Kashmir", deliveryFee: 40, codFee: 0, isFree: false, pins: "191111, 191112, 191113, 191114, 191115, 191116, 191121, 193401, 193411, 190015, 190007, 190021" },
  "Ganderbal": { name: "Ganderbal", division: "Kashmir", deliveryFee: 45, codFee: 0, isFree: false, pins: "191201, 191202, 191131, 191203, 191204" },
  "Bandipora": { name: "Bandipora", division: "Kashmir", deliveryFee: 45, codFee: 0, isFree: false, pins: "193501, 193502, 193503, 193504, 193505" },
  "Pulwama": { name: "Pulwama", division: "Kashmir", deliveryFee: 50, codFee: 0, isFree: false, pins: "192301, 192121, 192122, 192123, 192302, 192305, 192306, 192307, 191112" },
  "Anantnag": { name: "Anantnag (Islamabad)", division: "Kashmir", deliveryFee: 50, codFee: 0, isFree: false, pins: "192101, 192102, 192122, 192124, 192125, 192126, 192129, 192201, 192202, 192210, 192211, 192244, 192401" },
  "Kulgam": { name: "Kulgam", division: "Kashmir", deliveryFee: 50, codFee: 0, isFree: false, pins: "192231, 192232, 192233, 192234, 192235" },
  "Shopian": { name: "Shopian", division: "Kashmir", deliveryFee: 50, codFee: 0, isFree: false, pins: "192303, 192304, 192305, 192306, 192124" },
  "Kupwara": { name: "Kupwara", division: "Kashmir", deliveryFee: 55, codFee: 0, isFree: false, pins: "193222, 193221, 193223, 193224, 193225, 193124, 193153, 193228, 193301, 193302, 193303" },

  // Jammu Division (10 Districts)
  "Jammu": { name: "Jammu", division: "Jammu", deliveryFee: 70, codFee: 0, isFree: false, pins: "180001, 180002, 180003, 180004, 180005, 180006, 180007, 180008, 180009, 180010, 180011, 180012, 180015, 180016, 180017, 180018, 181101, 181102, 181121, 181201, 181205, 181206" },
  "Samba": { name: "Samba", division: "Jammu", deliveryFee: 75, codFee: 0, isFree: false, pins: "184121, 184141, 181133, 181141, 181143, 184120" },
  "Kathua": { name: "Kathua", division: "Jammu", deliveryFee: 80, codFee: 0, isFree: false, pins: "184101, 184102, 184104, 184121, 184133, 184141, 184142, 184143, 184151, 184201, 184202, 184203, 184206" },
  "Udhampur": { name: "Udhampur", division: "Jammu", deliveryFee: 75, codFee: 0, isFree: false, pins: "182101, 182104, 182108, 182118, 182121, 182122, 182124, 182125, 182126, 182141" },
  "Reasi": { name: "Reasi (Katra)", division: "Jammu", deliveryFee: 80, codFee: 0, isFree: false, pins: "182311, 182301, 182312, 182313, 182315, 185203" },
  "Ramban": { name: "Ramban (Banihal)", division: "Jammu", deliveryFee: 70, codFee: 0, isFree: false, pins: "182144, 182146, 182148, 182143, 182145, 182147" },
  "Doda": { name: "Doda (Bhaderwah)", division: "Jammu", deliveryFee: 85, codFee: 0, isFree: false, pins: "182202, 182601, 182201, 182203, 182205, 182221, 182222" },
  "Kishtwar": { name: "Kishtwar", division: "Jammu", deliveryFee: 90, codFee: 0, isFree: false, pins: "182204, 182205, 182206, 182207, 182132" },
  "Rajouri": { name: "Rajouri", division: "Jammu", deliveryFee: 85, codFee: 0, isFree: false, pins: "185131, 185132, 185135, 185151, 185153, 185201, 185202, 185211, 185212, 185233" },
  "Poonch": { name: "Poonch", division: "Jammu", deliveryFee: 90, codFee: 0, isFree: false, pins: "185101, 185102, 185111, 185121, 185211" }
};

function getStoreDistrictRates() {
  try {
    const raw = localStorage.getItem('jk_district_rates');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return Object.assign({}, DEFAULT_JK_DISTRICT_RATES, parsed);
      }
    }
  } catch(e) {}
  return Object.assign({}, DEFAULT_JK_DISTRICT_RATES);
}

// Live Product Stock & Inventory Engine
function getProductStock(productName) {
  try {
    const raw = localStorage.getItem('jk_stock_overrides');
    if (raw) {
      const overrides = JSON.parse(raw);
      if (overrides) {
        if (overrides[productName]) return overrides[productName];
        const lower = String(productName || '').toLowerCase().trim();
        for (const k in overrides) {
          if (k.toLowerCase().trim() === lower) return overrides[k];
        }
      }
    }
  } catch(e) {}
  return { status: 'in_stock', qty: 25 };
}

function isProductOutOfStock(productName) {
  const s = getProductStock(productName);
  if (!s) return false;
  if (s.status === 'out_of_stock') return true;
  if (s.qty !== undefined && Number(s.qty) <= 0) return true;
  return false;
}

function applyStockOverridesToStorefront() {
  try {
    const raw = localStorage.getItem('jk_stock_overrides');
    if (!raw) return;
    const overrides = JSON.parse(raw);
    if (!overrides || typeof overrides !== 'object') return;

    const cards = document.querySelectorAll('.product-card, .book-product-card');
    cards.forEach(card => {
      const titleEl = card.querySelector('.product-title');
      if (!titleEl) return;
      const title = titleEl.textContent.trim();

      let stock = null;
      for (const k in overrides) {
        if (k.toLowerCase().trim() === title.toLowerCase().trim()) {
          stock = overrides[k];
          break;
        }
      }
      if (!stock) return;

      const isOut = (stock.status === 'out_of_stock' || (stock.qty !== undefined && Number(stock.qty) <= 0));
      const isLow = (!isOut && (stock.status === 'low_stock' || (stock.qty !== undefined && Number(stock.qty) > 0 && Number(stock.qty) <= 5)));
      const qtyNum = (stock.qty !== undefined) ? Number(stock.qty) : (isOut ? 0 : 25);

      // Clean up previous dynamic stock badge
      const prevBadge = card.querySelector('.jk-dynamic-stock-badge');
      if (prevBadge) prevBadge.remove();

      if (isOut) {
        card.setAttribute('data-stock-status', 'out_of_stock');
        const badge = document.createElement('span');
        badge.className = 'jk-dynamic-stock-badge out-of-stock-badge';
        badge.style.cssText = 'position: absolute; top: 10px; right: 10px; z-index: 12; background: #fee2e2; color: #dc2626; border: 1.5px solid #ef4444; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 20px; box-shadow: 0 4px 10px rgba(220,38,38,0.25); display: flex; align-items: center; gap: 5px;';
        badge.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> OUT OF STOCK';
        card.style.position = 'relative';
        card.appendChild(badge);

        // Update Buy Buttons to Out of Stock
        const buyBtn = card.querySelector('.buy-btn');
        if (buyBtn) {
          if (!buyBtn.dataset.originalHtml) buyBtn.dataset.originalHtml = buyBtn.innerHTML;
          buyBtn.innerHTML = '<i class="fa-solid fa-ban"></i> Out of Stock';
          buyBtn.style.background = '#94a3b8';
          buyBtn.style.color = '#ffffff';
          buyBtn.style.cursor = 'not-allowed';
          buyBtn.disabled = true;
        }
        const cartBtn = card.querySelector('.btn-icon[title="Add to Cart"]');
        if (cartBtn) {
          cartBtn.disabled = true;
          cartBtn.style.opacity = '0.45';
          cartBtn.style.cursor = 'not-allowed';
        }
      } else if (isLow) {
        card.setAttribute('data-stock-status', 'low_stock');
        const badge = document.createElement('span');
        badge.className = 'jk-dynamic-stock-badge low-stock-badge';
        badge.style.cssText = 'position: absolute; top: 10px; right: 10px; z-index: 12; background: #fef3c7; color: #b45309; border: 1.5px solid #f59e0b; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 20px; box-shadow: 0 4px 10px rgba(180,83,9,0.2); display: flex; align-items: center; gap: 5px;';
        badge.innerHTML = `<i class="fa-solid fa-fire-flame-curved" style="color:#d97706;"></i> Only ${qtyNum} Left!`;
        card.style.position = 'relative';
        card.appendChild(badge);

        const buyBtn = card.querySelector('.buy-btn');
        if (buyBtn && buyBtn.disabled && buyBtn.dataset.originalHtml) {
          buyBtn.innerHTML = buyBtn.dataset.originalHtml;
          buyBtn.disabled = false;
          buyBtn.style.cursor = 'pointer';
        }
        const cartBtn = card.querySelector('.btn-icon[title="Add to Cart"]');
        if (cartBtn) {
          cartBtn.disabled = false;
          cartBtn.style.opacity = '1';
          cartBtn.style.cursor = 'pointer';
        }
      } else {
        card.setAttribute('data-stock-status', 'in_stock');
        const buyBtn = card.querySelector('.buy-btn');
        if (buyBtn && buyBtn.disabled && buyBtn.dataset.originalHtml) {
          buyBtn.innerHTML = buyBtn.dataset.originalHtml;
          buyBtn.disabled = false;
          buyBtn.style.cursor = 'pointer';
        }
        const cartBtn = card.querySelector('.btn-icon[title="Add to Cart"]');
        if (cartBtn) {
          cartBtn.disabled = false;
          cartBtn.style.opacity = '1';
          cartBtn.style.cursor = 'pointer';
        }
      }
    });
  } catch(e) {
    console.warn("Could not apply stock overrides:", e);
  }
}

// Master Catalog
const PRODUCT_CATALOG = {
  "Physical Education Master Notes": {
    author: "JK Study Hub Academic Faculty",
    mrp: 499,
    price: 249,
    category: "academic",
    badge: "JKBOSE • Classes 11 & 12",
    image: "images/products/physical-education-notes-cover.webp",
    images: [
      "images/products/physical-education-notes-cover.webp",
      "images/products/physical-education-notes-cover-white.webp"
    ],
    desc: "JKBOSE-aligned Physical Education theory and exam notes for Classes 11 and 12, with solved previous-year questions, practical-file guidance, sports rules, viva answers, and model answers.",
    edition: "2026 JKBOSE edition",
    contents: "Physical Education theory notes, solved PYQs, practical-file guide, sports rules, viva answers, and model answers.",
    specs: {
      length: "Not specified",
      width: "Not specified",
      thickness: "Not specified",
      pages: "Not specified",
      paper: "Printed format; paper details not specified"
    }
  },
  "Atomic Habits": {
    author: "James Clear",
    mrp: 499,
    price: 249,
    category: "books",
    badge: "✨ Featured",
    image: "images/books/atomic-habits-1.webp",
    images: ["images/books/atomic-habits-1.webp", "images/books/atomic-habits-2.webp", "images/books/atomic-habits-3.webp", "images/books/atomic-habits-4.webp"],
    desc: "An easy and proven way to build good habits and break bad ones. The #1 self-discipline handbook for students and high achievers.",
    specs: {
      length: "19.8 cm",
      width: "12.9 cm",
      thickness: "2.4 cm",
      pages: "320 pgs",
      paper: "70 GSM Cream Paper",
      binding: "Paperback",
      language: "English"
    }
  },
  "The Psychology of Money": {
    author: "Morgan Housel",
    mrp: 399,
    price: 220,
    category: "books",
    badge: "Youth Favorite",
    image: "images/books/psychology-of-money-1.webp",
    images: ["images/books/psychology-of-money-1.webp", "images/books/psychology-of-money-2.webp", "images/books/psychology-of-money-3.webp", "images/books/psychology-of-money-4.webp"],
    desc: "Timeless lessons on wealth, greed, and happiness. Crucial financial wisdom every young student should understand before college.",
    specs: {
      length: "19.8 cm",
      width: "12.9 cm",
      thickness: "2.0 cm",
      pages: "256 pgs",
      paper: "70 GSM Cream Paper",
      binding: "Paperback",
      language: "English"
    }
  },
  "Deep Work": {
    author: "Cal Newport",
    mrp: 499,
    price: 239,
    category: "books",
    badge: "Exam Prep Must-Have",
    image: "images/books/deep-work-1.webp",
    images: ["images/books/deep-work-1.webp", "images/books/deep-work-2.webp", "images/books/deep-work-3.webp", "images/books/deep-work-4.webp"],
    desc: "Rules for focused success in a distracted world. Master deep study concentration for NEET, JEE, and competitive exams.",
    specs: {
      length: "19.8 cm",
      width: "12.8 cm",
      thickness: "2.2 cm",
      pages: "304 pgs",
      paper: "70 GSM Natural Paper",
      binding: "Paperback",
      language: "English"
    }
  },
  "The Alchemist": {
    author: "Paulo Coelho",
    mrp: 350,
    price: 179,
    category: "books",
    badge: "Inspiring Classic",
    image: "images/books/the-alchemist-1.webp",
    images: ["images/books/the-alchemist-1.webp", "images/books/the-alchemist-2.webp", "images/books/the-alchemist-3.webp", "images/books/the-alchemist-4.webp"],
    desc: "A magical fable about following your dream. Beautiful, simple English prose that boosts reading fluency and vocabulary.",
    specs: {
      length: "19.8 cm",
      width: "12.9 cm",
      thickness: "1.6 cm",
      pages: "208 pgs",
      paper: "70 GSM Soft White",
      binding: "Paperback",
      language: "English"
    }
  },
  "The Kite Runner": {
    author: "Khaled Hosseini",
    mrp: 499,
    price: 260,
    category: "books",
    badge: "Epic Masterpiece",
    image: "images/books/the-kite-runner-1.webp",
    images: ["images/books/the-kite-runner-1.webp", "images/books/the-kite-runner-2.webp", "images/books/the-kite-runner-3.webp", "images/books/the-kite-runner-4.webp"],
    desc: "An unforgettable, heartbreaking story of the unlikely friendship between a wealthy boy and the son of his father's servant in Afghanistan.",
    specs: {
      length: "19.8 cm",
      width: "12.9 cm",
      thickness: "2.6 cm",
      pages: "384 pgs",
      paper: "70 GSM Cream Paper",
      binding: "Paperback",
      language: "English"
    }
  },
  "A Thousand Splendid Suns": {
    author: "Khaled Hosseini",
    mrp: 499,
    price: 260,
    category: "books",
    badge: "Emotional Journey",
    image: "images/books/thousand-splendid-suns-1.webp",
    images: ["images/books/thousand-splendid-suns-1.webp", "images/books/thousand-splendid-suns-2.webp", "images/books/thousand-splendid-suns-3.webp", "images/books/thousand-splendid-suns-4.webp"],
    desc: "A breathtaking story of two women brought together by war and tragedy in Kabul. Unputdownable modern literature.",
    specs: {
      length: "19.8 cm",
      width: "12.9 cm",
      thickness: "2.8 cm",
      pages: "432 pgs",
      paper: "70 GSM Cream Paper",
      binding: "Paperback",
      language: "English"
    }
  },
  "Secrets of Divine Love": {
    author: "A. Helwa",
    mrp: 599,
    price: 299,
    category: "books",
    badge: "Spiritual Bestseller",
    image: "images/books/secrets-of-divine-love-1.webp",
    images: ["images/books/secrets-of-divine-love-1.webp", "images/books/secrets-of-divine-love-2.webp", "images/books/secrets-of-divine-love-3.webp", "images/books/secrets-of-divine-love-4.webp"],
    desc: "A heart-centered, practical guide to using the Quran and Islamic spirituality to awaken divine love, peace, and hope.",
    specs: {
      length: "21.6 cm",
      width: "14.0 cm",
      thickness: "2.6 cm",
      pages: "400 pgs",
      paper: "80 GSM Royal White",
      binding: "Paperback",
      language: "English"
    }
  },
  "Reclaim Your Heart": {
    author: "Yasmin Mogahed",
    mrp: 450,
    price: 250,
    category: "books",
    badge: "Mental Peace Guide",
    image: "images/books/reclaim-your-heart-1.webp",
    images: ["images/books/reclaim-your-heart-1.webp", "images/books/reclaim-your-heart-2.webp", "images/books/reclaim-your-heart-3.webp", "images/books/reclaim-your-heart-4.webp"],
    desc: "Manual on freeing the heart from life's attachments, overcoming emotional pain, and staying mentally strong as a student.",
    specs: {
      length: "20.3 cm",
      width: "13.3 cm",
      thickness: "1.8 cm",
      pages: "240 pgs",
      paper: "70 GSM Cream Paper",
      binding: "Paperback",
      language: "English"
    }
  },
  "Wings of Fire": {
    author: "A.P.J. Abdul Kalam",
    mrp: 395,
    price: 199,
    category: "books",
    badge: "National Inspiration",
    image: "images/books/wings-of-fire-1.webp",
    images: ["images/books/wings-of-fire-1.webp", "images/books/wings-of-fire-2.webp", "images/books/wings-of-fire-3.webp", "images/books/wings-of-fire-4.webp"],
    desc: "Inspiring autobiography of Dr. Kalam—from a humble boy in Rameswaram to leading India's space and missile programs.",
    specs: {
      length: "19.8 cm",
      width: "13.0 cm",
      thickness: "1.5 cm",
      pages: "180 pgs",
      paper: "70 GSM Soft White",
      binding: "Paperback",
      language: "English"
    }
  },
  "Lucent's General Knowledge": {
    author: "Lucent Publication",
    mrp: 420,
    price: 250,
    category: "books",
    badge: "Exam Rank Booster",
    image: "images/books/lucent-gk-1.webp",
    images: ["images/books/lucent-gk-1.webp", "images/books/lucent-gk-2.webp", "images/books/lucent-gk-3.webp", "images/books/lucent-gk-4.webp"],
    desc: "Essential handbook covering Indian History, Polity, Geography, Economy, and General Science. The Bible for JKSSB & SSC exams.",
    specs: {
      length: "24.0 cm",
      width: "18.0 cm",
      thickness: "2.8 cm",
      pages: "450 pgs",
      paper: "65 GSM Crisp White",
      binding: "Paperback",
      language: "English"
    }
  },
  "Wren & Martin English Grammar": {
    author: "P.C. Wren & H. Martin",
    mrp: 550,
    price: 290,
    category: "books",
    badge: "Grammar Foundation",
    image: "images/books/wren-martin-1.webp",
    images: ["images/books/wren-martin-1.webp", "images/books/wren-martin-2.webp", "images/books/wren-martin-3.webp", "images/books/wren-martin-4.webp"],
    desc: "High School English Grammar and Composition. Comprehensive rules, sentence structures, vocabulary, and writing techniques.",
    specs: {
      length: "24.0 cm",
      width: "18.0 cm",
      thickness: "3.2 cm",
      pages: "520 pgs",
      paper: "70 GSM Natural White",
      binding: "Paperback",
      language: "English"
    }
  },

  "Printed PYQs & Syllabus": {
    price: 49,
    category: "notes",
    image: "images/products/printed-pyqs-syllabus.webp"
  },
  "Instant Notes (Per Subject)": {
    price: 150,
    category: "notes",
    image: "images/products/instant-notes.webp"
  },
  "Instant Notes": {
    price: 150,
    category: "notes",
    image: "images/products/instant-notes.webp"
  },
  "Exam Survival Kit": {
    price: 299,
    category: "standard",
    image: "images/products/exam-survival-kit.webp"
  },
  "Premium Spiral Copies (Set of 2)": {
    price: 149,
    category: "standard",
    image: "images/products/premium-spiral-copies.webp"
  },
  "Geometry Box Pro": {
    price: 170,
    category: "standard",
    image: "images/geometry-box.webp"
  },
  "The Holy Quran": {
    price: 200,
    category: "standard",
    image: "images/quran.webp"
  },
  "Beautiful Gift Diary": {
    price: 99,
    category: "standard",
    image: "images/diary.webp"
  },
  "Premium Pen Set": {
    price: 99,
    category: "standard",
    image: "images/products/premium-pen-set.webp"
  },
  "Desk Pen Stand": {
    price: 149,
    category: "standard",
    image: "images/pen-stand.webp"
  },
  "Folding Study Table": {
    price: 490,
    category: "standard",
    image: "images/study-table.webp"
  },
  "LED Study Table Lamp": {
    price: 299,
    category: "standard",
    image: "images/products/led-study-lamp.webp"
  },
  "Professional Form Filling": {
    price: 99,
    category: "form",
    image: "images/icon.svg"
  },
  "Form Filling Service": {
    price: 99,
    category: "form",
    image: "images/icon.svg"
  },
  "JKBOSE Class 10th Board Exam Master Kit (All 5 Subjects)": {
    price: 349,
    mrp: 650,
    category: "notes",
    image: "images/products/jkbose-class10-master-kit.webp"
  },
  "JKBOSE Class 12th Board Exam Master Kit (PCB / PCM / Arts)": {
    price: 399,
    mrp: 799,
    category: "notes",
    image: "images/products/jkbose-class12-master-kit.webp"
  },
  "JKBOSE Board Solved Papers & Guide": {
    price: 199,
    mrp: 350,
    category: "notes",
    image: "images/products/jkbose-solved-papers.webp"
  },
  "Board Exam Stationery Combo": {
    price: 249,
    mrp: 450,
    category: "stationery",
    image: "images/products/board-exam-stationery-combo.webp"
  },
  "PDF Printing & Spiral Binding": {
    price: 99,
    mrp: 160,
    category: "notes",
    image: "images/products/pdf-printing-spiral.webp"
  },
  "Spectra paper A4": {
    mrp: 349,
    price: 249,
    category: "stationery",
    badge: "✨ Fresh Stock",
    image: "images/products/spectra-paper-a4-1.jpg"
  },
  "DOMS COLOUR PENCILS": {
    mrp: 59,
    price: 39,
    category: "stationery",
    badge: "🔥 Bestseller",
    image: "images/products/doms-colour-pencils-1.jpg"
  },
  "Classmate Geometry Box": {
    mrp: 200,
    price: 185,
    category: "stationery",
    badge: "✨ Featured",
    image: "images/products/classmate-geometry-box-1.jpg"
  }
};

// --- DATA ACCESS LAYER ---
function getCart() {
  try {
    const raw = localStorage.getItem('jk_cart') || localStorage.getItem('cart');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch(e) {
    return [];
  }
}

function saveCart(cart) {
  const json = JSON.stringify(cart);
  localStorage.setItem('jk_cart', json);
  localStorage.setItem('cart', json);
  updateNavBadges();
}

function getWishlist() {
  try {
    const raw = localStorage.getItem('jk_wishlist') || localStorage.getItem('wishlist');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch(e) {
    return [];
  }
}

function saveWishlist(wishlist) {
  const json = JSON.stringify(wishlist);
  localStorage.setItem('jk_wishlist', json);
  localStorage.setItem('wishlist', json);
  updateNavBadges();
}

function clearUserWishlist() {
  if (confirm("Are you sure you want to clear all items from your Wishlist?")) {
    saveWishlist([]);
    if (typeof syncHeartIcons === 'function') syncHeartIcons();
    if (typeof renderAccountWishlist === 'function') renderAccountWishlist();
    if (typeof renderWishlistPage === 'function') renderWishlistPage();
    if (typeof showToast === 'function') showToast("Wishlist cleared!");
  }
}

function getValidCustomerPhone(order) {
  if (!order) return '';
  
  // 1. Check order.phone (exclude fixed pincode 193121)
  const raw = String(order.phone || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (digits !== '193121' && digits.length >= 10) {
    const m = digits.match(/[6789]\d{9}$/);
    if (m) return m[0];
  }
  
  // 2. Search other fields if phone was corrupted or shifted
  const candidates = [order.name, order.address, order.product, order.orderId];
  for (let c of candidates) {
    const text = String(c || '').trim();
    const m = text.match(/[6789]\d{9}/);
    if (m && m[0] !== '193121') {
      return m[0];
    }
  }
  return '';
}

// Deterministic & Persistent 4-Digit Delivery Verification OTP Engine
function getDeterministicOrderOtp(orderId) {
  const str = String(orderId || '').trim();
  if (!str) return '1234';
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  const num = (Math.abs(hash) % 9000) + 1000;
  return String(num);
}

function saveOrderOtpToRegistry(orderId, otp) {
  if (!orderId || !otp) return;
  try {
    const reg = JSON.parse(localStorage.getItem('jk_order_otps') || '{}');
    if (reg[orderId] !== otp) {
      reg[orderId] = otp;
      localStorage.setItem('jk_order_otps', JSON.stringify(reg));
    }
  } catch(e) {}
}

function getOrderDeliveryOtp(order) {
  if (!order) return '';
  const orderId = String(order.orderId || order.order_id || (typeof order === 'string' ? order : '')).trim();
  if (!orderId) return '';

  // 1. If order object already has a valid 4-digit numeric OTP, preserve and record it
  const existing = (typeof order === 'object') ? (order.deliveryOtp || order.delivery_otp) : null;
  if (existing && String(existing).trim().match(/^\d{4}$/)) {
    const validOtp = String(existing).trim();
    saveOrderOtpToRegistry(orderId, validOtp);
    return validOtp;
  }

  // 2. Check local persistent registry
  try {
    const reg = JSON.parse(localStorage.getItem('jk_order_otps') || '{}');
    if (reg[orderId] && String(reg[orderId]).trim().match(/^\d{4}$/)) {
      const regOtp = String(reg[orderId]).trim();
      if (typeof order === 'object') {
        order.deliveryOtp = regOtp;
      }
      return regOtp;
    }
  } catch(e) {}

  // 3. Strictly deterministic 4-digit code based on unique Order ID (guarantees identical OTP forever)
  const deterministicOtp = getDeterministicOrderOtp(orderId);
  saveOrderOtpToRegistry(orderId, deterministicOtp);
  if (typeof order === 'object') {
    order.deliveryOtp = deterministicOtp;
  }
  return deterministicOtp;
}

function autoHealOrders(orders) {
  if (!Array.isArray(orders)) return [];
  let changed = false;
  orders.forEach(order => {
    const cleanDigits = String(order.phone || '').replace(/\D/g, '');
    // If phone is just pincode 193121 or invalid length
    if (cleanDigits === '193121' || !cleanDigits.match(/^[6789]\d{9}$/)) {
      const fixed = getValidCustomerPhone(order);
      if (fixed) {
        order.phone = fixed;
        changed = true;
      }
    }
    // If order.name was accidentally saved as a mobile number, fix name
    if (String(order.name || '').match(/^[6789]\d{9}$/) && order.orderId && !order.orderId.startsWith('ORD-')) {
      order.name = order.orderId;
      changed = true;
    }
    // Guarantee 100% identical Delivery Verification OTP across all views
    const consistentOtp = getOrderDeliveryOtp(order);
    if (order.deliveryOtp !== consistentOtp) {
      order.deliveryOtp = consistentOtp;
      changed = true;
    }
  });
  if (changed) {
    try {
      localStorage.setItem('jk_orders', JSON.stringify(orders));
    } catch(e) {}
  }
  return orders;
}

function getOrders() {
  try {
    const raw = localStorage.getItem('jk_orders');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const orders = Array.isArray(parsed) ? parsed : [];
    const purgedIds = JSON.parse(localStorage.getItem('jk_purged_order_ids') || '[]');
    const resetTs = Number(localStorage.getItem('jk_orders_reset_timestamp') || 0);

    const valid = orders.filter(o => {
      if (!o || !o.orderId) return false;
      const up = String(o.orderId || '').trim().toUpperCase();
      if (purgedIds.includes(up)) return false;
      if (o.timestamp && Number(o.timestamp) <= resetTs) return false;
      return true;
    });

    return autoHealOrders(valid);
  } catch(e) {
    return [];
  }
}

function saveOrders(orders) {
  localStorage.setItem('jk_orders', JSON.stringify(orders));
  updateNavBadges();
}

// --- PURGE / RESET STORE ORDERS (START FRESH) ---
function clearAllStoreOrders(silent = false) {
  try {
    localStorage.setItem('jk_orders', '[]');
    localStorage.removeItem('jk_orders_db');
    localStorage.removeItem('jk_locked_orders');
    localStorage.removeItem('jk_orders_purge_before');
  } catch(e) {}

  updateNavBadges();

  if (typeof renderAccountOrders === 'function') {
    renderAccountOrders();
  }

  if (!silent && typeof showToast === 'function') {
    showToast("🧹 Local orders cleared.");
  }
}

// Fresh start flag (preserves existing local & remote orders)
(function runStoreGlobalFreshPurge() {
  const PURGE_FLAG = 'jk_fresh_start_purge_20261012_v6';
  try {
    if (!localStorage.getItem(PURGE_FLAG)) {
      localStorage.setItem(PURGE_FLAG, 'true');
    }
  } catch(e) {}
})();

function getCurrentUser() {
  if (window.currentUser) return window.currentUser;
  try {
    return JSON.parse(localStorage.getItem('jk_study_user') || 'null');
  } catch(e) {
    return null;
  }
}

function setCurrentUser(user) {
  window.currentUser = user;
  if (user) {
    try { localStorage.setItem('jk_study_user', JSON.stringify(user)); } catch(e) {}
  } else {
    try { localStorage.removeItem('jk_study_user'); } catch(e) {}
  }
  if (typeof updateOwnerUIProtection === 'function') {
    updateOwnerUIProtection();
  }
  updateAuthUI();
  updateNavBadges();
  if (typeof renderAccountDashboard === 'function') {
    renderAccountDashboard();
  }
}

function getUserCandidatePhones(user) {
  const phones = new Set();
  if (user) {
    const p1 = String(user.phoneNumber || user.phone || '').replace(/\D/g, '').slice(-10);
    if (p1 && p1.length === 10) phones.add(p1);
  }
  try {
    const prof = JSON.parse(localStorage.getItem('jk_customer_profile') || '{}');
    const p2 = String(prof.phone || '').replace(/\D/g, '').slice(-10);
    if (p2 && p2.length === 10) phones.add(p2);
  } catch(e) {}
  try {
    const last = JSON.parse(localStorage.getItem('jk_last_checkout_details') || '{}');
    const p3 = String(last.phone || '').replace(/\D/g, '').slice(-10);
    if (p3 && p3.length === 10) phones.add(p3);
  } catch(e) {}
  try {
    const devOrders = JSON.parse(localStorage.getItem('jk_orders') || '[]');
    devOrders.forEach(o => {
      const p4 = String(o.phone || '').replace(/\D/g, '').slice(-10);
      if (p4 && p4.length === 10 && !STRICT_STORE_OWNER_PHONES.includes(p4)) {
        phones.add(p4);
      }
    });
  } catch(e) {}
  return Array.from(phones);
}

// --- NAV BADGES UPDATER ---
function updateNavBadges() {
  const cart = getCart();
  const wishlist = getWishlist();
  const user = getCurrentUser();
  const isOwner = (typeof isStrictStoreOwner === 'function') ? isStrictStoreOwner(user) : false;
  
  let totalOrdersCount = 0;
  if (isOwner) {
    totalOrdersCount = getOrders().length;
  } else if (user) {
    const candidatePhones = getUserCandidatePhones(user);
    const uEmail = String(user.email || '').trim().toLowerCase();
    const orders = getOrders();
    const userOrders = orders.filter(o => {
      const oPhone = String(o.phone || '').replace(/\D/g, '').slice(-10);
      const oEmail = String(o.userEmail || o.email || '').trim().toLowerCase();
      if (uEmail && oEmail && oEmail === uEmail) return true;
      if (candidatePhones.includes(oPhone) && !STRICT_STORE_OWNER_PHONES.includes(oPhone)) return true;
      return false;
    });
    totalOrdersCount = userOrders.length;
  } else {
    totalOrdersCount = 0;
  }

  const totalCartQty = cart.reduce((acc, item) => acc + (parseInt(item.qty) || 1), 0);
  const totalCartValue = cart.reduce((acc, item) => acc + ((Number(item.price) || 0) * (parseInt(item.qty) || 1)), 0);
  const totalWishlistCount = wishlist.length;

  // P3: Floating Sticky Mobile Cart Bar Live Updates
  const stickyCartBar = document.getElementById('stickyMobileCartBar');
  const stickyCartBadge = document.getElementById('stickyCartBadge');
  const stickyCartCountLabel = document.getElementById('stickyCartCountLabel');
  const stickyCartTotalPrice = document.getElementById('stickyCartTotalPrice');
  const floatingOffers = document.getElementById('storeFloatingOffers');

  if (stickyCartBar) {
    if (totalCartQty > 0) {
      stickyCartBar.style.display = 'flex';
      if (stickyCartBadge) stickyCartBadge.innerText = totalCartQty;
      if (stickyCartCountLabel) stickyCartCountLabel.innerText = `${totalCartQty} Item${totalCartQty === 1 ? '' : 's'} in Cart`;
      if (stickyCartTotalPrice) stickyCartTotalPrice.innerText = `₹${totalCartValue}`;
    } else {
      stickyCartBar.style.display = 'none';
    }
  }
  if (floatingOffers) {
    var isDismissed = floatingOffers.classList.contains('is-dismissed') || 
                      floatingOffers.hidden || 
                      (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('store_offers_dismissed') === 'true');
    if (isDismissed) {
      floatingOffers.classList.add('is-dismissed');
      floatingOffers.style.setProperty('display', 'none', 'important');
      floatingOffers.hidden = true;
    } else {
      floatingOffers.classList.toggle('is-cart-active', totalCartQty > 0);
    }
  }

  const cartBadges = document.querySelectorAll('.nav-badge-count, #cartCount');
  cartBadges.forEach(el => {
    if (totalCartQty > 0) {
      el.style.display = 'inline-block';
      el.innerText = totalCartQty;
    } else {
      el.style.display = 'none';
    }
  });

  const wishlistBadges = document.querySelectorAll('.wishlist-badge-count, #wishlistCount');
  wishlistBadges.forEach(el => {
    if (totalWishlistCount > 0) {
      el.style.display = 'inline-block';
      el.innerText = totalWishlistCount;
    } else {
      el.style.display = 'none';
    }
  });

  const orderBadges = document.querySelectorAll('.orders-badge-count, #ordersCount');
  orderBadges.forEach(el => {
    if (totalOrdersCount > 0) {
      el.style.display = 'inline-block';
      el.innerText = totalOrdersCount;
    } else {
      el.style.display = 'none';
    }
  });
}

// --- AUTHENTICATION UI LAYER ---
function updateAuthUI() {
  const user = getCurrentUser();
  const authContainers = document.querySelectorAll('.store-auth-cluster');

  authContainers.forEach(container => {
    if (user) {
      const firstName = (user.displayName || 'Student').split(' ')[0];
      const avatarSrc = user.photoURL || 'ceo-placeholder.svg';
      container.innerHTML = `
        <div style="position: relative; display: inline-block;">
          <button type="button" onclick="toggleStoreUserDropdown(this)" style="display: flex; align-items: center; gap: 8px; background: #eff6ff; border: 1px solid #bfdbfe; padding: 5px 12px; border-radius: 50px; cursor: pointer; color: #1e3a8a; font-weight: 700; font-size: 13px;">
            <img src="${avatarSrc}" alt="Avatar" style="width: 24px; height: 24px; border-radius: 50%; object-fit: cover;" onerror="this.src='https://cdn-icons-png.flaticon.com/512/3135/3135715.png'">
            <span>${firstName}</span>
            <i class="fa-solid fa-chevron-down" style="font-size: 10px;"></i>
          </button>
          <div class="store-user-dropdown" style="display: none; position: absolute; right: 0; top: 110%; width: 220px; background: white; border: 1px solid #e2e8f0; border-radius: 12px; box-shadow: 0 10px 25px rgba(0,0,0,0.1); z-index: 10001; padding: 12px;">
            <div style="border-bottom: 1px solid #f1f5f9; padding-bottom: 8px; margin-bottom: 8px;">
              <p style="margin: 0; font-weight: 700; font-size: 14px; color: #1e293b;">${user.displayName || 'Student'}</p>
              <p style="margin: 3px 0 0; font-size: 12px; color: #64748b; word-break: break-all;">${user.email || ''}</p>
            </div>
            <a href="account.html#orders" style="display: flex; align-items: center; gap: 8px; color: #334155; text-decoration: none; padding: 8px; border-radius: 6px; font-size: 13px; font-weight: 600;">
              <i class="fa-solid fa-box" style="color: #10b981;"></i> My Orders
            </a>
            <a href="account.html#wishlist" style="display: flex; align-items: center; gap: 8px; color: #334155; text-decoration: none; padding: 8px; border-radius: 6px; font-size: 13px; font-weight: 600;">
              <i class="fa-solid fa-heart" style="color: #ef4444;"></i> My Wishlist
            </a>
            <a href="cart.html" style="display: flex; align-items: center; gap: 8px; color: #334155; text-decoration: none; padding: 8px; border-radius: 6px; font-size: 13px; font-weight: 600;">
              <i class="fa-solid fa-cart-shopping" style="color: #2563eb;"></i> My Cart
            </a>
            <div style="border-top: 1px solid #f1f5f9; margin-top: 8px; padding-top: 8px;">
              <button onclick="handleStoreSignOut()" style="width: 100%; text-align: left; background: none; border: none; color: #ef4444; font-size: 13px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 8px; padding: 6px 8px;">
                <i class="fa-solid fa-arrow-right-from-bracket"></i> Sign Out
              </button>
            </div>
          </div>
        </div>
      `;
    } else {
      container.innerHTML = `
        <button type="button" onclick="openPhoneAuthModal()" class="store-nav-btn" style="background: #ffffff; border: 1px solid #cbd5e1; color: #1e293b; font-weight: 700; padding: 6px 12px; border-radius: 8px; display: inline-flex; align-items: center; gap: 8px; cursor: pointer;">
          <svg style="width: 16px; height: 16px;" viewBox="0 0 48 48">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
          </svg>
          <span>Sign In</span>
        </button>
      `;
    }
  });
}

function toggleStoreUserDropdown(btn) {
  const dropdown = btn.parentElement.querySelector('.store-user-dropdown');
  if (dropdown) {
    dropdown.style.display = dropdown.style.display === 'none' ? 'block' : 'none';
  }
}

// Close dropdowns on outside click
document.addEventListener('click', function(e) {
  if (!e.target.closest('.store-auth-cluster')) {
    document.querySelectorAll('.store-user-dropdown').forEach(d => d.style.display = 'none');
  }
});

function fallbackLoginPrompt() {
  const name = prompt("Enter your Name to sign in to JK Study Hub:", "Student");
  if (name && name.trim()) {
    const user = {
      displayName: name.trim(),
      email: `${name.trim().toLowerCase().replace(/\s+/g, '')}@student.jkstudyhub.online`,
      photoURL: 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png',
      uid: 'student_' + Date.now()
    };
    setCurrentUser(user);
    showToast(`Welcome, ${user.displayName}!`);
  }
}

function handleStoreSignOut() {
  if (typeof firebase !== 'undefined' && firebase.auth) {
    firebase.auth().signOut().catch(() => {});
  }
  try {
    localStorage.removeItem('jk_admin_unlocked');
    sessionStorage.removeItem('jk_admin_unlocked');
  } catch(e) {}
  setCurrentUser(null);
  if (typeof updateOwnerUIProtection === 'function') {
    updateOwnerUIProtection();
  }
  if (typeof renderAccountDashboard === 'function') renderAccountDashboard();
  if (typeof renderAccountOrders === 'function') renderAccountOrders();
  showToast("You have signed out successfully.");
}

// --- TOAST NOTIFICATION ---
function showToast(message, linkUrl, linkText) {
  let toast = document.getElementById('shopToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'shopToast';
    toast.style.cssText = `
      position: fixed;
      bottom: 25px;
      left: 50%;
      transform: translateX(-50%) translateY(100px);
      background: #0f172a;
      color: white;
      padding: 14px 24px;
      border-radius: 50px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.3);
      font-size: 14px;
      font-weight: 600;
      z-index: 99999;
      display: flex;
      align-items: center;
      gap: 12px;
      transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
      opacity: 0;
      pointer-events: none;
      max-width: 90%;
    `;
    document.body.appendChild(toast);
  }

  let html = `<span>${message}</span>`;
  if (linkUrl && linkText) {
    html += `<a href="${linkUrl}" style="background: #2563eb; color: white; text-decoration: none; padding: 6px 14px; border-radius: 20px; font-size: 12px; font-weight: 700; white-space: nowrap;">${linkText}</a>`;
  }
  toast.innerHTML = html;
  toast.style.pointerEvents = 'auto';
  toast.style.opacity = '1';
  toast.style.transform = 'translateX(-50%) translateY(0)';

  clearTimeout(window._toastTimeout);
  window._toastTimeout = setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(-50%) translateY(100px)';
    toast.style.pointerEvents = 'none';
  }, 4000);
}

// --- CART ACTIONS ---
function addToCart(name, price, type, category) {
  if (typeof isProductOutOfStock === 'function' && isProductOutOfStock(name)) {
    alert(`⚠️ Sorry! "${name}" is currently Out of Stock.\nThe seller is replenishing inventory shortly. You can contact us on WhatsApp for emergency book reservations.`);
    return;
  }
  const clickEvent = typeof event !== 'undefined' ? event : null;
  const card = clickEvent && clickEvent.target ? clickEvent.target.closest('.product-card') : null;
  const catalog = PRODUCT_CATALOG[name] || {};

  let finalPrice = getCustomPrice(name, price || catalog.price);
  if (!finalPrice && card) {
    const pEl = card.querySelector('.product-price');
    if (pEl) finalPrice = parseInt(pEl.innerText.replace(/[^0-9]/g, ''));
  }
  finalPrice = getCustomPrice(name, finalPrice || 99);

  let finalImg = catalog.image;
  if (!finalImg && card) {
    const imEl = card.querySelector('img');
    if (imEl) finalImg = imEl.getAttribute('src');
  }
  finalImg = finalImg || 'images/icon.svg';

  const finalCat = category || catalog.category || 'standard';

  let cart = getCart();
  const existingIdx = cart.findIndex(i => i.name === name);

  if (existingIdx > -1) {
    cart[existingIdx].qty = (parseInt(cart[existingIdx].qty) || 1) + 1;
  } else {
    cart.push({
      name: name,
      price: finalPrice,
      category: finalCat,
      image: finalImg,
      qty: 1
    });
  }

  saveCart(cart);
  if (window.JKAnalytics) {
    JKAnalytics.trackClick(name, 'Add to Cart', finalCat);
  }
  if (document.getElementById('cartDrawerBackdrop')) {
    renderCartDrawer();
    openCartDrawer();
  } else {
    showToast(`🛒 "${name}" added to Cart!`, 'cart.html', 'View Cart ➔');
  }
}

function updateCartQty(index, delta) {
  let cart = getCart();
  if (!cart[index]) return;

  cart[index].qty = (parseInt(cart[index].qty) || 1) + delta;
  if (cart[index].qty <= 0) {
    cart.splice(index, 1);
  }
  saveCart(cart);
  if (typeof renderCartPage === 'function') {
    renderCartPage();
  }
  if (document.getElementById('cartDrawerBackdrop')) renderCartDrawer();
}

function removeFromCart(index) {
  let cart = getCart();
  if (!cart[index]) return;
  const name = cart[index].name;
  cart.splice(index, 1);
  saveCart(cart);
  showToast(`Removed "${name}" from cart`);
  if (typeof renderCartPage === 'function') {
    renderCartPage();
  }
  if (document.getElementById('cartDrawerBackdrop')) renderCartDrawer();
}

function openCartDrawer() {
  const drawer = document.getElementById('cartDrawerBackdrop');
  if (!drawer) return;
  drawer.classList.add('active');
  drawer.setAttribute('aria-hidden', 'false');
  document.body.dataset.cartDrawerPreviousOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  const closeButton = drawer.querySelector('.cart-drawer-close');
  if (closeButton) closeButton.focus();
}

function closeCartDrawer() {
  const drawer = document.getElementById('cartDrawerBackdrop');
  if (!drawer) return;
  drawer.classList.remove('active');
  drawer.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = document.body.dataset.cartDrawerPreviousOverflow || '';
  delete document.body.dataset.cartDrawerPreviousOverflow;
}

const JK_FREE_DELIVERY_THRESHOLD = 1499;
const JK_MEGA_OFFER_THRESHOLD = 3499;
const JK_MEGA_OFFER_DISCOUNT = 100;

function renderCartDrawer() {
  const drawer = document.getElementById('cartDrawerBackdrop');
  const itemsContainer = document.getElementById('cartDrawerItems');
  if (!drawer || !itemsContainer) return;

  const cart = getCart();
  const subtotal = cart.reduce((sum, item) => sum + (Number(item.price) || 0) * (parseInt(item.qty, 10) || 1), 0);
  const totalQuantity = cart.reduce((sum, item) => sum + (parseInt(item.qty, 10) || 1), 0);
  const discount = subtotal >= JK_MEGA_OFFER_THRESHOLD ? JK_MEGA_OFFER_DISCOUNT : 0;
  const total = cart.length ? Math.max(0, subtotal - discount + 5) : 0;

  itemsContainer.replaceChildren();
  if (!cart.length) {
    const empty = document.createElement('p');
    empty.textContent = 'Your bag is empty. Add a product to continue.';
    empty.style.cssText = 'padding:24px 0;color:#65736a;text-align:center;font-size:13px;';
    itemsContainer.appendChild(empty);
  } else {
    cart.forEach((item, index) => {
      const quantity = parseInt(item.qty, 10) || 1;
      const row = document.createElement('div');
      row.className = 'cart-drawer-item';

      const image = document.createElement('img');
      image.src = item.image || item.img || 'images/icon.svg';
      image.alt = item.name || 'Store product';

      const details = document.createElement('div');
      const name = document.createElement('p');
      name.className = 'cart-drawer-item-name';
      name.textContent = item.name || 'Store product';
      const price = document.createElement('div');
      price.className = 'cart-drawer-item-price';
      price.textContent = `₹${Number(item.price) || 0} each`;
      const quantityControls = document.createElement('div');
      quantityControls.className = 'cart-drawer-quantity';

      const decrement = document.createElement('button');
      decrement.type = 'button';
      decrement.textContent = '−';
      decrement.setAttribute('aria-label', `Decrease quantity of ${item.name || 'product'}`);
      decrement.addEventListener('click', () => updateCartQty(index, -1));
      const count = document.createElement('span');
      count.textContent = String(quantity);
      const increment = document.createElement('button');
      increment.type = 'button';
      increment.textContent = '+';
      increment.setAttribute('aria-label', `Increase quantity of ${item.name || 'product'}`);
      increment.addEventListener('click', () => updateCartQty(index, 1));

      quantityControls.append(decrement, count, increment);
      details.append(name, price, quantityControls);

      const lineTotal = document.createElement('strong');
      lineTotal.textContent = `₹${(Number(item.price) || 0) * quantity}`;
      row.append(image, details, lineTotal);
      itemsContainer.appendChild(row);
    });
  }

  const countEl = document.getElementById('cartDrawerCount');
  if (countEl) countEl.textContent = totalQuantity ? `(${totalQuantity})` : '(0)';
  const totalEl = document.getElementById('cartDrawerTotal');
  if (totalEl) totalEl.textContent = `₹${total}`;
  const checkoutButton = drawer.querySelector('.cart-drawer-checkout');
  if (checkoutButton) checkoutButton.disabled = cart.length === 0;

  const offerMessage = document.getElementById('cartDrawerOfferMessage');
  const progress = document.getElementById('cartDrawerOfferProgress');
  if (offerMessage && progress) {
    const nextTarget = subtotal < JK_FREE_DELIVERY_THRESHOLD ? JK_FREE_DELIVERY_THRESHOLD : JK_MEGA_OFFER_THRESHOLD;
    const percent = Math.min(100, Math.round((subtotal / nextTarget) * 100));
    progress.style.width = `${percent}%`;
    if (subtotal < JK_FREE_DELIVERY_THRESHOLD) {
      offerMessage.textContent = `Add ₹${JK_FREE_DELIVERY_THRESHOLD - subtotal} more to qualify for free delivery across Jammu & Kashmir. ₹100 off starts at ₹3,499.`;
    } else if (subtotal < JK_MEGA_OFFER_THRESHOLD) {
      offerMessage.textContent = `Free delivery unlocked across Jammu & Kashmir. Add ₹${JK_MEGA_OFFER_THRESHOLD - subtotal} more for ₹100 off.`;
    } else {
      offerMessage.textContent = 'Free delivery across Jammu & Kashmir and the ₹100 offer are unlocked.';
    }
  }
}

function moveToWishlist(index) {
  let cart = getCart();
  if (!cart[index]) return;
  const item = cart[index];

  let wishlist = getWishlist();
  if (!wishlist.find(w => w.name === item.name)) {
    wishlist.push({
      name: item.name,
      price: item.price,
      category: item.category,
      image: item.image
    });
    saveWishlist(wishlist);
  }

  cart.splice(index, 1);
  saveCart(cart);

  showToast(`❤️ Saved "${item.name}" to Wishlist!`, 'account.html#wishlist', 'View Wishlist ➔');
  if (typeof renderCartPage === 'function') {
    renderCartPage();
  }
}

// --- WISHLIST ACTIONS ---
function toggleFavorite(btn, productName) {
  const card = btn ? btn.closest('.product-card') : null;
  const title = productName || (card && card.querySelector('.product-title') ? card.querySelector('.product-title').innerText.trim() : '');
  if (!title) return;

  const catalog = PRODUCT_CATALOG[title] || {};
  let wishlist = getWishlist();
  const existingIdx = wishlist.findIndex(w => w.name === title);

  if (existingIdx > -1) {
    wishlist.splice(existingIdx, 1);
    saveWishlist(wishlist);
    if (btn) btn.classList.remove('active');
    showToast(`Removed from Wishlist`);
  } else {
    let finalPrice = catalog.price;
    if (!finalPrice && card) {
      const pEl = card.querySelector('.product-price');
      if (pEl) finalPrice = parseInt(pEl.innerText.replace(/[^0-9]/g, ''));
    }
    finalPrice = finalPrice || 99;

    let finalImg = catalog.image;
    if (!finalImg && card) {
      const imEl = card.querySelector('img');
      if (imEl) finalImg = imEl.getAttribute('src');
    }
    finalImg = finalImg || 'images/icon.svg';

    wishlist.push({
      name: title,
      price: finalPrice,
      category: catalog.category || 'standard',
      image: finalImg
    });
    saveWishlist(wishlist);
    if (btn) btn.classList.add('active');
    showToast(`❤️ Saved to Wishlist!`, 'account.html#wishlist', 'View Wishlist ➔');
  }

  syncHeartIcons();

  if (typeof renderWishlistPage === 'function') {
    renderWishlistPage();
  }
}

function syncHeartIcons() {
  const wishlist = getWishlist();
  document.querySelectorAll('.product-card').forEach(c => {
    const t = c.querySelector('.product-title');
    if (t) {
      const title = t.innerText.trim();
      const h = c.querySelector('.wishlist-icon');
      if (h) {
        if (wishlist.find(w => w.name === title)) {
          h.classList.add('active');
        } else {
          h.classList.remove('active');
        }
      }
    }
  });
}

function removeFromWishlist(index) {
  let wishlist = getWishlist();
  if (!wishlist[index]) return;
  const name = wishlist[index].name;
  wishlist.splice(index, 1);
  saveWishlist(wishlist);
  showToast(`Removed "${name}" from Wishlist`);
  syncHeartIcons();
  if (typeof renderWishlistPage === 'function') {
    renderWishlistPage();
  }
}

function moveWishlistToCart(index) {
  let wishlist = getWishlist();
  if (!wishlist[index]) return;
  const item = wishlist[index];

  let cart = getCart();
  const existingIdx = cart.findIndex(c => c.name === item.name);
  if (existingIdx > -1) {
    cart[existingIdx].qty = (parseInt(cart[existingIdx].qty) || 1) + 1;
  } else {
    cart.push({
      name: item.name,
      price: item.price,
      category: item.category,
      image: item.image,
      qty: 1
    });
  }
  saveCart(cart);

  wishlist.splice(index, 1);
  saveWishlist(wishlist);

  showToast(`🛒 Moved "${item.name}" to Cart!`, 'cart.html', 'View Cart ➔');
  syncHeartIcons();
  if (typeof renderWishlistPage === 'function') {
    renderWishlistPage();
  }
}

// --- RENDER DEDICATED CART PAGE (cart.html) ---
function renderCartPage() {
  const container = document.getElementById('cartItemsList');
  const summaryBox = document.getElementById('cartSummaryCard');
  if (!container) return;

  const cart = getCart();

  if (cart.length === 0) {
    container.innerHTML = `
      <div style="background: white; border-radius: 16px; padding: 60px 20px; text-align: center; border: 1px solid #e2e8f0; box-shadow: 0 4px 15px rgba(0,0,0,0.02);">
        <div style="width: 90px; height: 90px; background: #eff6ff; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px; font-size: 38px; color: #2563eb;">
          <i class="fa-solid fa-cart-shopping"></i>
        </div>
        <h3 style="font-size: 22px; color: #1e293b; font-weight: 700; margin-bottom: 8px;">Your Cart is Empty</h3>
        <p style="color: #64748b; font-size: 14px; max-width: 420px; margin: 0 auto 24px; line-height: 1.5;">Looks like you haven't added any books, notes, or stationery yet. Explore our store to find what you need!</p>
        <a href="store.html" style="display: inline-block; background: #2563eb; color: white; padding: 12px 28px; border-radius: 8px; font-weight: 700; text-decoration: none; font-size: 15px; box-shadow: 0 4px 12px rgba(37,99,235,0.25);">Explore Store</a>
      </div>
    `;
    if (summaryBox) summaryBox.style.display = 'none';
    const countEl = document.getElementById('cartHeaderCount');
    if (countEl) countEl.innerText = '(0 items)';
    return;
  }

  if (summaryBox) summaryBox.style.display = 'block';

  let subtotal = 0;
  let totalQty = 0;

  cart.forEach((item) => {
    const q = parseInt(item.qty) || 1;
    subtotal += item.price * q;
    totalQty += q;
  });

  const autoDiscount = (subtotal >= JK_MEGA_OFFER_THRESHOLD) ? JK_MEGA_OFFER_DISCOUNT : 0;
  const qualifiesFreeShipping = (subtotal >= JK_FREE_DELIVERY_THRESHOLD);
  const qualifiesMegaOffer = (subtotal >= JK_MEGA_OFFER_THRESHOLD);
  const diffToFree = Math.max(0, JK_FREE_DELIVERY_THRESHOLD - subtotal);
  const diffToMega = Math.max(0, JK_MEGA_OFFER_THRESHOLD - subtotal);
  const progressPercent = qualifiesMegaOffer ? 100 : (qualifiesFreeShipping ? Math.min(100, Math.round((subtotal / JK_MEGA_OFFER_THRESHOLD) * 100)) : Math.min(100, Math.round((subtotal / JK_FREE_DELIVERY_THRESHOLD) * 100)));

  let itemsHtml = `
    <!-- Dynamic J&K ₹1,499+ delivery and ₹3,499+ offers progress strip -->
    <div style="background: ${qualifiesMegaOffer ? '#f0fdf4' : (qualifiesFreeShipping ? '#f0fdf4' : '#eff6ff')}; border: 1.5px solid ${qualifiesMegaOffer ? '#22c55e' : (qualifiesFreeShipping ? '#86efac' : '#bfdbfe')}; border-radius: 14px; padding: 14px 18px; margin-bottom: 20px; box-shadow: 0 2px 10px rgba(0,0,0,0.03);">
      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap:wrap; gap:8px; margin-bottom: 8px;">
        <div style="display: flex; align-items: center; gap: 8px; font-size: 13.5px; font-weight: 700; color: ${qualifiesMegaOffer ? '#15803d' : (qualifiesFreeShipping ? '#166534' : '#1e40af')};">
          <i class="fa-solid fa-gift" style="font-size: 16px; color: ${qualifiesMegaOffer ? '#16a34a' : '#2563eb'};"></i>
          <span>${qualifiesMegaOffer ? '🎉 <strong>₹100 offer unlocked.</strong> Orders ₹1,499+ qualify for free delivery across Jammu & Kashmir; confirm your PIN at checkout.' : (qualifiesFreeShipping ? `🚚 Free delivery unlocked across Jammu &amp; Kashmir. Add <strong style="color:#b45309;">₹${diffToMega}</strong> more to unlock the <strong>₹100 discount</strong>.` : `🚚 Add <strong style="color:#b45309;">₹${diffToFree}</strong> to reach ₹1,499 for free delivery across Jammu &amp; Kashmir. Enter your PIN to confirm.`)}</span>
        </div>
        <span style="font-size: 11.5px; background: ${qualifiesMegaOffer ? '#16a34a' : (qualifiesFreeShipping ? '#22c55e' : '#2563eb')}; color: white; font-weight: 800; padding: 3px 10px; border-radius: 20px;">
          ${qualifiesMegaOffer ? '₹100 OFFER UNLOCKED' : (qualifiesFreeShipping ? 'FREE DELIVERY UNLOCKED' : `${progressPercent}% COMPLETED`)}
        </span>
      </div>
      <div style="width: 100%; height: 7px; background: ${qualifiesFreeShipping ? '#dcfce7' : '#dbeafe'}; border-radius: 10px; overflow: hidden;">
        <div style="width: ${progressPercent}%; height: 100%; background: ${qualifiesMegaOffer ? '#16a34a' : (qualifiesFreeShipping ? '#22c55e' : 'linear-gradient(90deg, #3b82f6, #2563eb)')}; border-radius: 10px; transition: width 0.4s ease;"></div>
      </div>
      <div style="font-size: 11px; color: #64748b; margin-top: 6px; display: flex; align-items: center; justify-content: space-between;">
        <span><strong>₹1,499+ free delivery across J&amp;K</strong> • <strong>₹3,499+ (₹100 OFF)</strong></span>
        <span>${qualifiesMegaOffer ? '<strong style="color:#16a34a;">₹100 offer unlocked</strong>' : 'Delivery charges confirmed by PIN at checkout'}</span>
      </div>
    </div>
  `;

  cart.forEach((item, index) => {
    const q = parseInt(item.qty) || 1;
    const itemTotal = item.price * q;

    itemsHtml += `
      <div style="background: white; border: 1px solid #e2e8f0; border-radius: 14px; padding: 18px; margin-bottom: 16px; display: flex; gap: 18px; align-items: center; box-shadow: 0 2px 8px rgba(0,0,0,0.02);">
        <img src="${item.image || 'images/icon.svg'}" alt="${item.name}" style="width: 85px; height: 85px; object-fit: cover; border-radius: 10px; border: 1px solid #f1f5f9; flex-shrink: 0;">
        <div style="flex-grow: 1;">
          ${(item.isCombo || (item.name && item.name.startsWith('[COMBO PACK]'))) ? `
            <div style="margin-bottom: 5px;">
              <span style="font-size: 11px; font-weight: 800; background: #dcfce7; color: #15803d; padding: 2px 8px; border-radius: 4px; display: inline-flex; align-items: center; gap: 4px;">
                <i class="fa-solid fa-gift"></i> ${Number(item.comboSavings) > 0 ? `Combo discount: Save ₹${Number(item.comboSavings)}` : 'Combo Pack'}
              </span>
            </div>
          ` : ''}
          <h4 style="font-size: 16px; font-weight: 700; color: #1e293b; margin: 0 0 6px;">${item.name}</h4>
          ${item.comboDetails ? `<div style="font-size: 12px; color: #475569; margin-bottom: 6px;">📦 Package includes: <strong>${item.comboDetails}</strong></div>` : ''}
          <div style="font-size: 13px; color: #64748b; margin-bottom: 10px;">
            <span>${(item.isCombo || (item.name && item.name.startsWith('[COMBO PACK]'))) ? 'Combo Price:' : 'Price:'} <strong>₹${item.price}</strong></span>
            ${Number(item.comboRegularPrice) > Number(item.price) ? `<div style="font-size:12px; color:#15803d; margin-top:3px;">Regular total ₹${Number(item.comboRegularPrice)} · combo saves ₹${Number(item.comboSavings) || (Number(item.comboRegularPrice) - Number(item.price))}</div>` : ''}
          </div>
          <div style="display: flex; align-items: center; gap: 16px; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden;">
              <button onclick="updateCartQty(${index}, -1)" style="background: #f8fafc; border: none; padding: 6px 12px; cursor: pointer; font-size: 14px; font-weight: bold; color: #475569;">−</button>
              <span style="padding: 6px 14px; font-weight: 700; font-size: 14px; background: white;">${q}</span>
              <button onclick="updateCartQty(${index}, 1)" style="background: #f8fafc; border: none; padding: 6px 12px; cursor: pointer; font-size: 14px; font-weight: bold; color: #475569;">+</button>
            </div>
            <button onclick="removeFromCart(${index})" style="background: none; border: none; color: #ef4444; font-size: 13px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 5px;">
              <i class="fa-solid fa-trash-can"></i> Remove
            </button>
            <button onclick="moveToWishlist(${index})" style="background: none; border: none; color: #64748b; font-size: 13px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 5px;">
              <i class="fa-regular fa-heart"></i> Save for Later
            </button>
          </div>
        </div>
        <div style="text-align: right; min-width: 90px;">
          <div style="font-size: 18px; font-weight: 800; color: #0f172a;">₹${itemTotal}</div>
        </div>
      </div>
    `;
  });

  container.innerHTML = itemsHtml;

  const countEl = document.getElementById('cartHeaderCount');
  if (countEl) countEl.innerText = `(${totalQty} items)`;

  const subtotalEl = document.getElementById('summarySubtotal');
  if (subtotalEl) subtotalEl.innerText = '₹' + subtotal;

  const discountRow = document.getElementById('cartAutoDiscountRow');
  const discountAmtEl = document.getElementById('cartAutoDiscountAmount');
  if (discountRow) {
    if (autoDiscount > 0) {
      discountRow.style.display = 'flex';
      if (discountAmtEl) discountAmtEl.innerText = '-₹' + autoDiscount;
    } else {
      discountRow.style.display = 'none';
    }
  }

  const finalCartTotal = Math.max(0, subtotal - autoDiscount + 5);
  const totalEl = document.getElementById('summaryTotal');
  if (totalEl) totalEl.innerText = '₹' + finalCartTotal;

  const itemsCountText = document.getElementById('summaryItemsCount');
  if (itemsCountText) itemsCountText.innerText = `Price (${totalQty} items)`;

  const checkoutBtn = document.getElementById('proceedCheckoutBtn');
  if (checkoutBtn) checkoutBtn.innerText = `Proceed to Checkout (₹${finalCartTotal}) ➔`;
}

// --- RENDER DEDICATED WISHLIST PAGE (account.html#wishlist) ---
function renderWishlistPage() {
  const container = document.getElementById('wishlistGrid');
  if (!container) return;

  const wishlist = getWishlist();
  const countEl = document.getElementById('wishlistHeaderCount');
  if (countEl) countEl.innerText = `(${wishlist.length} items)`;

  if (wishlist.length === 0) {
    container.innerHTML = `
      <div style="grid-column: 1 / -1; background: white; border-radius: 16px; padding: 60px 20px; text-align: center; border: 1px solid #e2e8f0; box-shadow: 0 4px 15px rgba(0,0,0,0.02);">
        <div style="width: 90px; height: 90px; background: #fef2f2; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px; font-size: 38px; color: #ef4444;">
          <i class="fa-solid fa-heart"></i>
        </div>
        <h3 style="font-size: 22px; color: #1e293b; font-weight: 700; margin-bottom: 8px;">Your Wishlist is Empty</h3>
        <p style="color: #64748b; font-size: 14px; max-width: 420px; margin: 0 auto 24px; line-height: 1.5;">Tap the heart icon on any product in our store to save items you love. They will be saved right here!</p>
        <a href="store.html" style="display: inline-block; background: #2563eb; color: white; padding: 12px 28px; border-radius: 8px; font-weight: 700; text-decoration: none; font-size: 15px; box-shadow: 0 4px 12px rgba(37,99,235,0.25);">Browse Store</a>
      </div>
    `;
    return;
  }

  let html = '';
  wishlist.forEach((item, index) => {
    html += `
      <div class="product-card" style="position: relative;">
        <button onclick="removeFromWishlist(${index})" style="position: absolute; top: 12px; right: 12px; background: white; border: none; border-radius: 50%; width: 34px; height: 34px; box-shadow: 0 2px 8px rgba(0,0,0,0.15); cursor: pointer; color: #ef4444; font-size: 16px; display: flex; align-items: center; justify-content: center; z-index: 10;" title="Remove from Wishlist">
          <i class="fa-solid fa-xmark"></i>
        </button>
        <img src="${item.image || 'images/icon.svg'}" alt="${item.name}" class="product-img" style="height: 190px; object-fit: cover;">
        <div class="product-info">
          <h3 class="product-title" style="font-size: 17px; margin-bottom: 6px;">${item.name}</h3>
          <div class="product-footer" style="margin-top: 15px;">
            <span class="product-price" style="font-size: 20px;">₹${item.price}</span>
            <div style="display: flex; gap: 8px;">
              <button onclick="moveWishlistToCart(${index})" class="buy-btn" style="background: #10b981; font-size: 13px; padding: 8px 14px; display: flex; align-items: center; gap: 6px;">
                <i class="fa-solid fa-cart-shopping"></i> Add to Cart
              </button>
              <button onclick="openCheckout('${item.name}', ${item.price}, 'physical', '${item.category}')" class="buy-btn" style="font-size: 13px; padding: 8px 14px;">
                Buy Now
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

// --- LIVE DELIVERY TRACKER & ORDERS ENGINE (STEP 2) ---
let currentOrderFilter = 'all'; // 'all', 'active', 'delivered'
let currentOrderStatusFilter = 'all'; // 'all', 'in_progress', 'delivered', 'cancelled'
let currentOwnerOrderView = 'store'; // 'store' (all store orders) vs 'personal' (owner's personal orders)
let currentOrderSearchQuery = '';

// Universal Bulletproof Helper: Check if an order is Cash on Delivery (COD) vs Paid Online
function isCodOrder(order) {
  if (!order) return false;

  // 1. Explicit paymentMethod flag
  if (order.paymentMethod === 'cod') return true;

  // 2. Check order status text for explicit Cash on Delivery markers
  const st = String(order.status || '').toLowerCase();
  if (st.includes('cash on delivery') || st.includes('cod') || st.includes('pay on delivery') || st.includes('doorstep')) {
    return true;
  }

  // 3. Check product description or title for COD annotations
  const prod = String(order.product || '').toLowerCase();
  if (prod.includes('cash on delivery') || prod.includes('(cod)') || prod.includes('pay at doorstep')) {
    return true;
  }

  // 4. Check txnId text for Cash on Delivery descriptors
  const txn = String(order.txnId || '').trim().toUpperCase();
  if (txn.startsWith('COD') || txn === 'CASH_ON_DELIVERY' || txn === 'CASH ON DELIVERY' || txn === 'CASH' || txn === 'N/A' || txn === '-' || txn === '') {
    if (order.paymentMethod === 'prepaid' || order.paymentMethod === 'online') {
      return false;
    }
    return true;
  }

  // 5. If marked prepaid / online with real transaction ID
  if (order.paymentMethod === 'prepaid' || order.paymentMethod === 'online') {
    return false;
  }

  // 6. Real Razorpay / Online payment IDs start with 'pay_' or 'rzp_'
  if (txn.startsWith('PAY_') || txn.startsWith('RZP_') || txn.startsWith('UPI_') || txn.startsWith('TXN_')) {
    return false;
  }

  // Default: if transaction id is absent or too short to be a gateway ref, treat as COD
  if (!txn || txn.length < 5) {
    return true;
  }

  return false;
}

function getOrderStatusInfo(rawStatus, orderObj) {
  const s = String(rawStatus || 'Confirmed').trim().toLowerCase();
  const isCod = orderObj ? isCodOrder(orderObj) : (s.includes('cash on delivery') || s.includes('cod'));
  
  if (s.includes('cancel')) {
    return {
      step: -1,
      label: 'Order Cancelled',
      percent: 0,
      badgeBg: '#fee2e2',
      badgeColor: '#b91c1c',
      badgeBorder: '#fecaca',
      badgeIcon: 'fa-ban',
      summaryText: 'This order was cancelled. Please contact support on WhatsApp for queries.'
    };
  }
  if (s.includes('deliver') || s.includes('complete')) {
    return {
      step: 4,
      label: isCod ? 'Delivered & Cash Collected' : 'Delivered Successfully',
      percent: 100,
      badgeBg: '#dcfce7',
      badgeColor: '#15803d',
      badgeBorder: '#bbf7d0',
      badgeIcon: 'fa-house-circle-check',
      summaryText: isCod ? 'Order delivered successfully at customer doorstep. Cash collected.' : 'Delivered successfully at customer doorstep in Pattan / Kashmir.'
    };
  }
  if (s.includes('out') || s.includes('route') || s.includes('way') || s.includes('transit') || s.includes('pattan')) {
    return {
      step: 3,
      label: s.includes('way') ? 'On the Way' : 'Out for Delivery (Pattan)',
      percent: 78,
      badgeBg: '#fef3c7',
      badgeColor: '#b45309',
      badgeBorder: '#fde68a',
      badgeIcon: 'fa-truck-fast',
      summaryText: isCod ? 'Our delivery associate is on the way. Please keep cash ready at doorstep.' : 'Our delivery associate is on the way to your delivery address.'
    };
  }
  if (s.includes('dispatch') || s.includes('ship') || s.includes('pack')) {
    return {
      step: 2,
      label: s.includes('ship') ? 'Shipped' : 'Dispatched from Hub',
      percent: 48,
      badgeBg: '#ede9fe',
      badgeColor: '#6d28d9',
      badgeBorder: '#ddd6fe',
      badgeIcon: 'fa-box-open',
      summaryText: 'Your order has been verified and shipped from our Pattan Hub.'
    };
  }
  
  // Step 1: Confirmed
  if (isCod) {
    return {
      step: 1,
      label: 'Order Placed (COD)',
      percent: 16,
      badgeBg: '#fef3c7',
      badgeColor: '#b45309',
      badgeBorder: '#fde68a',
      badgeIcon: 'fa-hand-holding-dollar',
      summaryText: 'Cash on Delivery order confirmed. Collect cash at doorstep before delivery.'
    };
  }

  // Step 1: Paid Online
  return {
    step: 1,
    label: 'Order Confirmed (Prepaid)',
    percent: 16,
    badgeBg: '#e0f2fe',
    badgeColor: '#0369a1',
    badgeBorder: '#bae6fd',
    badgeIcon: 'fa-circle-check',
    summaryText: 'Prepaid order confirmed and payment received online.'
  };
}

// --- AUTHORIZED STORE TEAM ROLES ---
// Master Owner Credentials: Strictly limited to Sahil's verified Owner Google accounts:
const STRICT_STORE_OWNER_EMAILS = [
  'sahilsspace20@gmail.com', 
  'sahilsspace@gmail.com', 
  'info.jkstudyhub@gmail.com'
];
const STRICT_STORE_OWNER_PHONES = ['9622605714'];

function isOwnerIdentity(email, phone) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  // Owner permission is ONLY given if authenticated with one of the verified owner emails:
  if (cleanEmail && STRICT_STORE_OWNER_EMAILS.includes(cleanEmail)) {
    return true;
  }
  return false;
}

function isStrictStoreOwner(user) {
  if (!user) return false;
  const cleanEmail = String(user.email || '').trim().toLowerCase();
  return STRICT_STORE_OWNER_EMAILS.includes(cleanEmail);
}

// Delivery Team Phones:
const DELIVERY_BOY_PHONES = [
  // '9876543210'
];

function getUserStoreRole(user) {
  if (!user) return 'student';

  if (isStrictStoreOwner(user)) {
    return 'owner';
  }

  const phone = String(user.phoneNumber || user.phone || '').replace(/\D/g, '').slice(-10);
  if (phone && DELIVERY_BOY_PHONES.some(p => p.slice(-10) === phone)) {
    return 'delivery';
  }
  return 'student';
}

function isAdminUnlocked() {
  const user = getCurrentUser();
  if (!user) return false;
  return isStrictStoreOwner(user);
}

function updateOwnerUIProtection() {
  const user = getCurrentUser();
  const isOwner = isStrictStoreOwner(user);

  // If not owner, purge any lingering admin keys
  if (!isOwner) {
    try {
      localStorage.removeItem('jk_admin_unlocked');
      sessionStorage.removeItem('jk_admin_unlocked');
    } catch(e) {}
  }
}

// Clean up any stale admin tokens on page startup
(function enforceAuthIntegrity() {
  try {
    const user = getCurrentUser();
    if (!user || !isStrictStoreOwner(user)) {
      localStorage.removeItem('jk_admin_unlocked');
      sessionStorage.removeItem('jk_admin_unlocked');
    }
  } catch(e) {}
})();

// --- DISCREET OWNER SHORTCUT TO SELLER PANEL (100% hidden from customers) ---
// 1. Keyboard Shortcut: Ctrl+Shift+S or Cmd+Shift+S
// 2. URL Query/Hash trigger: ?seller or #seller
// 3. Hidden triple-click / tap on any footer or copyright text
(function initSecretSellerAccess() {
  try {
    // URL trigger (e.g., store.html?seller or account.html#seller)
    if (window.location.search.includes('seller') || window.location.hash.toLowerCase().includes('seller')) {
      window.location.href = 'seller.html';
      return;
    }

    // Keyboard shortcut (Ctrl+Shift+S or Cmd+Shift+S)
    window.addEventListener('keydown', function(e) {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'S' || e.key === 's')) {
        e.preventDefault();
        window.location.href = 'seller.html';
      }
    });

    // Hidden triple-click / tap on footer copyright
    let clickCount = 0;
    let clickTimer = null;
    document.addEventListener('click', function(e) {
      const target = e.target;
      if (!target) return;
      const text = (target.innerText || target.textContent || '').toLowerCase();
      const isFooterOrCopy = target.closest('footer') || text.includes('jk study hub') || text.includes('rights reserved') || text.includes('2026');
      if (isFooterOrCopy) {
        clickCount++;
        clearTimeout(clickTimer);
        if (clickCount >= 3) {
          clickCount = 0;
          window.location.href = 'seller.html';
        } else {
          clickTimer = setTimeout(function() { clickCount = 0; }, 1200);
        }
      }
    });
  } catch(e) {}
})();

function updateOrderStatusByAdmin(orderId, newStatus, skipPrompt = false) {
  let orders = getOrders();
  const targetId = String(orderId || '').trim();
  const targetUpper = targetId.toUpperCase();
  
  // Find case-insensitive or by orderId/txnId
  const idx = orders.findIndex(o => {
    const oId = String(o.orderId || '').trim().toUpperCase();
    const tId = String(o.txnId || '').trim().toUpperCase();
    return oId === targetUpper || (tId && tId === targetUpper);
  });

  if (idx !== -1) {
    const matchedOrderId = orders[idx].orderId;
    const currentStatus = String(orders[idx].status || '').trim();

    // STRICT OTP VERIFICATION FOR DELIVERED & CANCELLED STATUSES (Wishmaster Security)
    if ((newStatus === 'Delivered' || newStatus === 'Cancelled') && !skipPrompt) {
      if (typeof openDeliveryOtpVerificationModal === 'function') {
        openDeliveryOtpVerificationModal(matchedOrderId, newStatus);
        return;
      }
      const expectedOtp = getOrderDeliveryOtp(orders[idx]);
      if (expectedOtp) {
        const entered = prompt(`🔐 Enter 4-digit OTP provided by student for Order ${matchedOrderId}:\n(Or enter Master PIN 0000 to bypass)`, "");
        if (!entered) {
          showToast(`❌ Action aborted: OTP required for ${newStatus}.`);
          if (typeof renderAccountOrders === 'function') { renderAccountOrders(); }
          return;
        }
        if (entered.trim() !== String(expectedOtp).trim() && entered.trim() !== '0000') {
          alert(`❌ Invalid OTP! Please request correct 4-digit code shown on customer account.`);
          if (typeof renderAccountOrders === 'function') { renderAccountOrders(); }
          return;
        }
      }
    }

    orders[idx].status = newStatus;
    orders[idx].statusUpdatedAt = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    
    // Update or clear jk_locked_orders so it reflects owner's latest action
    try {
      let locked = JSON.parse(localStorage.getItem('jk_locked_orders') || '{}');
      if (newStatus === 'Delivered' || newStatus === 'Cancelled') {
        locked[matchedOrderId] = newStatus;
      } else {
        delete locked[matchedOrderId];
      }
      localStorage.setItem('jk_locked_orders', JSON.stringify(locked));
    } catch(e) {}
    
    saveOrders(orders);
    
    // Sync update to Google Apps Script (both query params and body for 100% Apps Script reliability)
    if (SCRIPT_URL) {
      try {
        const params = new URLSearchParams();
        params.append('action', 'update_status');
        params.append('order_id', matchedOrderId);
        params.append('status', newStatus);
        
        fetch(SCRIPT_URL + '?' + params.toString(), {
          method: 'POST',
          mode: 'no-cors',
          body: params.toString(),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        }).catch(err => console.warn('Status sync notice:', err));
      } catch(e) {}
    }
    
    showToast(`✅ Status updated to: ${newStatus}`);
    if (typeof renderAccountOrders === 'function') { renderAccountOrders(); }
    if (typeof renderOrdersPage === 'function') { renderOrdersPage(); }
  } else {
    // If order was not in local cache, still update Google Sheets directly!
    if (SCRIPT_URL) {
      try {
        const params = new URLSearchParams();
        params.append('action', 'update_status');
        params.append('order_id', targetId);
        params.append('status', newStatus);
        fetch(SCRIPT_URL + '?' + params.toString(), {
          method: 'POST',
          mode: 'no-cors',
          body: params.toString(),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        }).catch(() => {});
      } catch(e) {}
    }
    showToast(`✅ Status updated to: ${newStatus}`);
  }
}

function sendCustomerWhatsAppStatusUpdate(orderId) {
  let orders = getOrders();
  const order = orders.find(o => o.orderId === orderId);
  if (!order) return;
  
  let validPhone = getValidCustomerPhone(order);
  
  // If phone is missing, invalid, or was mistakenly set to pincode 193121
  if (!validPhone || validPhone.length !== 10) {
    const input = prompt(
      `Please confirm the 10-digit WhatsApp mobile number for ${order.name || 'this customer'} (Order: ${order.orderId}):`, 
      ""
    );
    if (!input) return;
    const match = input.match(/[6789]\d{9}/);
    if (!match) {
      alert("Invalid number! Please enter a valid 10-digit Indian phone number starting with 6, 7, 8, or 9.");
      return;
    }
    validPhone = match[0];
    order.phone = validPhone;
    saveOrders(orders); // Permanently save so you never have to re-enter it!
  }
  
  const isCod = isCodOrder(order);
  const statusInfo = getOrderStatusInfo(order.status, order);
  const customerName = (order.name && !order.name.match(/^[6789]\d{9}$/)) ? order.name : 'Student';
  
  const paymentLine = isCod 
    ? `💵 *Payment Mode:* Cash on Delivery (COD)\n💰 *Amount to Pay at Doorstep:* ₹${order.amount || 0}\n⚠️ *Please keep exact cash ready during delivery.*`
    : `✅ *Payment Mode:* Paid Online (Prepaid)\n💰 *Amount Paid:* ₹${order.amount || 0}`;

  const text = encodeURIComponent(
    `Dear ${customerName},\n\n` +
    `🚚 Update on your JK Study Hub Order #${order.orderId}:\n` +
    `Status: *${statusInfo.label}*\n` +
    `Items: ${order.product}\n` +
    `Delivery Location: ${order.address}\n\n` +
    `${paymentLine}\n\n` +
    `Thank you for studying with JK Study Hub!`
  );
  
  window.open(`https://wa.me/91${validPhone}?text=${text}`, '_blank');
}

function handleOrderSearchInput(query) {
  currentOrderSearchQuery = (query || '').trim().toLowerCase();
  const clearBtn = document.getElementById('clearOrderFilterBtn');
  if (clearBtn) {
    clearBtn.style.display = currentOrderSearchQuery.length > 0 ? 'inline-flex' : 'none';
  }
  if (typeof renderAccountOrders === 'function') { renderAccountOrders(); }
}

function executeOrderSearch() {
  const input = document.getElementById('orderSearchInput');
  if (input) {
    currentOrderSearchQuery = input.value.trim().toLowerCase();
    const clearBtn = document.getElementById('clearOrderFilterBtn');
    if (clearBtn) clearBtn.style.display = currentOrderSearchQuery ? 'inline-flex' : 'none';
    if (typeof renderAccountOrders === 'function') { renderAccountOrders(); }
  }
}

function resetOrderSearch() {
  currentOrderSearchQuery = '';
  const input = document.getElementById('orderSearchInput');
  if (input) input.value = '';
  const clearBtn = document.getElementById('clearOrderFilterBtn');
  if (clearBtn) clearBtn.style.display = 'none';
  if (typeof renderAccountOrders === 'function') { renderAccountOrders(); }
}

function setOrderStatusFilter(filter) {
  currentOrderStatusFilter = filter;
  currentOrderFilter = filter;
  ['all', 'active', 'delivered', 'in_progress', 'cancelled'].forEach(f => {
    const el = document.getElementById('filterPill' + f.charAt(0).toUpperCase() + f.slice(1));
    if (el) {
      if (f === filter) el.classList.add('active');
      else el.classList.remove('active');
    }
  });
  if (typeof renderAccountOrders === 'function') { renderAccountOrders(); }
}

function setOwnerOrderView(view) {
  currentOwnerOrderView = view;
  if (typeof renderAccountOrders === 'function') { renderAccountOrders(); }
}

function cancelOrderByCustomer(orderId) {
  if (!confirm(`Are you sure you want to cancel order #${orderId}?`)) return;
  updateOrderStatusByAdmin(orderId, 'Cancelled');
  if (typeof showToast === 'function') {
    showToast('❌ Order has been cancelled successfully.');
  }
}

// --- RENDER DEDICATED ORDERS PAGE (account.html#orders) ---
function renderOrdersPage() {
  if (typeof renderAccountOrders === 'function') {
    return renderAccountOrders();
  }
  const container = document.getElementById('ordersListContainer');
  if (!container) return;

  const user = getCurrentUser();
  const isOwner = (typeof isStrictStoreOwner === 'function' && isStrictStoreOwner(user));

  // Update Admin Toggle button state
  const adminBtn = document.getElementById('adminToggleBtn');
  if (adminBtn) {
    if (isOwner) {
      adminBtn.style.display = 'inline-flex';
      adminBtn.innerHTML = '<i class="fa-solid fa-crown" style="color: #f59e0b;"></i> Store Owner (Admin)';
      adminBtn.style.background = '#fef3c7';
      adminBtn.style.color = '#b45309';
      adminBtn.style.borderColor = '#fcd34d';
    } else {
      adminBtn.style.display = 'none';
    }
  }

  const allOrders = getOrders();
  
  // For normal logged-in students, only show THEIR orders!
  let baseOrders = allOrders;
  if (!isOwner && user) {
    const uPhone = String(user.phoneNumber || user.phone || '').replace(/\D/g, '').slice(-10);
    const uEmail = String(user.email || '').trim().toLowerCase();
    
    baseOrders = allOrders.filter(o => {
      const oPhone = String(o.phone || '').replace(/\D/g, '').slice(-10);
      const oEmail = String(o.userEmail || '').trim().toLowerCase();
      if (uPhone && oPhone === uPhone) return true;
      if (uEmail && oEmail === uEmail) return true;
      return false;
    });
  }

  const countEl = document.getElementById('ordersHeaderCount');
  if (countEl) countEl.innerText = `${baseOrders.length} Orders`;

  if (baseOrders.length === 0) {
    container.innerHTML = `
      <div style="background: white; border-radius: 16px; padding: 60px 20px; text-align: center; border: 1px solid #e2e8f0; box-shadow: 0 4px 15px rgba(0,0,0,0.02);">
        <div style="width: 90px; height: 90px; background: #f0fdf4; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px; font-size: 38px; color: #10b981;">
          <i class="fa-solid fa-box-open"></i>
        </div>
        <h3 style="font-size: 22px; color: #1e293b; font-weight: 700; margin-bottom: 8px;">No Orders Found</h3>
        <p style="color: #64748b; font-size: 14px; max-width: 440px; margin: 0 auto 24px; line-height: 1.5;">When you purchase notes, printed PYQs, stationery, or book online form filling services, your order receipts, tracking numbers, and real-time delivery progress in Pattan will appear right here!</p>
        <a href="store.html" style="display: inline-block; background: #2563eb; color: white; padding: 12px 28px; border-radius: 8px; font-weight: 700; text-decoration: none; font-size: 15px; box-shadow: 0 4px 12px rgba(37,99,235,0.25);">Explore Store</a>
      </div>
    `;
    return;
  }

  // Filter orders according to active tabs & search query
  let filtered = baseOrders.filter(order => {
    const info = getOrderStatusInfo(order.status, order);
    
    // Status filter
    if (currentOrderFilter === 'active' && (info.step === 4 || info.step === -1)) {
      return false;
    }
    if (currentOrderFilter === 'delivered' && info.step !== 4) {
      return false;
    }
    
    // Search query filter
    if (currentOrderSearchQuery) {
      const q = currentOrderSearchQuery;
      const idMatch = (order.orderId || '').toLowerCase().includes(q);
      const phoneMatch = (order.phone || '').toLowerCase().includes(q);
      const nameMatch = (order.name || '').toLowerCase().includes(q);
      const productMatch = (order.product || '').toLowerCase().includes(q);
      const txnMatch = (order.txnId || '').toLowerCase().includes(q);
      if (!idMatch && !phoneMatch && !nameMatch && !productMatch && !txnMatch) {
        return false;
      }
    }
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div style="background: white; border-radius: 16px; padding: 50px 20px; text-align: center; border: 1px solid #e2e8f0; margin-top: 10px;">
        <i class="fa-solid fa-magnifying-glass" style="font-size: 32px; color: #94a3b8; margin-bottom: 12px;"></i>
        <h4 style="font-size: 18px; color: #1e293b; font-weight: 700; margin: 0 0 8px;">No matching orders found</h4>
        <p style="color: #64748b; font-size: 13.5px; margin: 0 0 16px;">Try searching with your 6-digit Order ID (e.g. ORD-123456) or your 10-digit mobile number.</p>
        <button onclick="resetOrderSearch()" style="background: #2563eb; color: white; border: none; padding: 8px 18px; border-radius: 8px; font-weight: 700; cursor: pointer; font-size: 13px;">Clear Search</button>
      </div>
    `;
    return;
  }

  let html = '';
  filtered.forEach((order, index) => {
    const safeOrderId = order.orderId || ('ORD-' + index);
    const isCod = isCodOrder(order);
    const isLocked = (order.status === 'Delivered' || order.status === 'Cancelled');
    const statusInfo = getOrderStatusInfo(order.status, order);
    const waMessage = encodeURIComponent(`Hi JK Study Hub, I am inquiring about my Order ${safeOrderId} (${isCod ? 'Cash on Delivery' : 'TXN: ' + order.txnId}) for ${order.product}.`);
    
    // Step classes for Flipkart/Amazon stepper
    let s1Class = 'completed';
    let s2Class = statusInfo.step >= 2 ? 'completed' : (statusInfo.step === 1 ? 'active' : '');
    let s3Class = statusInfo.step >= 3 ? 'completed' : (statusInfo.step === 2 ? 'active' : '');
    let s4Class = statusInfo.step >= 4 ? 'completed' : (statusInfo.step === 3 ? 'active' : '');

    // Step descriptions
    let s1Desc = isCod ? 'Pay on Delivery' : 'Paid Online';
    let s2Desc = statusInfo.step >= 2 ? 'Dispatched' : 'Packed at Hub';
    let s3Desc = statusInfo.step >= 3 ? 'En Route (Pattan)' : 'Local Delivery';
    let s4Desc = statusInfo.step >= 4 ? 'Delivered' : 'Expected Shortly';

    const matchedBook = (typeof BOOK_CATALOG_DATA !== 'undefined' ? BOOK_CATALOG_DATA : []).find(b => order.product && order.product.includes(b.name)) || (PRODUCT_CATALOG[order.product] ? { image: PRODUCT_CATALOG[order.product].image } : null);
    const orderImgSrc = (matchedBook && matchedBook.photos && matchedBook.photos[0]) ? matchedBook.photos[0] : ((matchedBook && matchedBook.image) ? matchedBook.image : (order.image || ''));

    html += `
      <div style="background: white; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; margin-bottom: 24px; box-shadow: 0 4px 15px rgba(0,0,0,0.02); transition: transform 0.2s ease;">
        
        <!-- Order Header -->
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #f1f5f9; padding-bottom: 14px; margin-bottom: 18px; flex-wrap: wrap; gap: 10px;">
          <div>
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
              <span style="font-family: monospace; font-size: 15px; font-weight: 800; color: #1e293b; background: #f1f5f9; padding: 5px 12px; border-radius: 6px; letter-spacing: 0.5px; border: 1px solid #e2e8f0;">
                ${safeOrderId}
              </span>
              <span style="font-size: 12.5px; color: #64748b;">
                <i class="fa-regular fa-calendar"></i> ${order.date}
              </span>
            </div>
          </div>
          
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="background: ${statusInfo.badgeBg}; color: ${statusInfo.badgeColor}; border: 1px solid ${statusInfo.badgeBorder}; font-size: 12.5px; font-weight: 700; padding: 5px 14px; border-radius: 20px; display: inline-flex; align-items: center; gap: 6px;">
              <i class="fa-solid ${statusInfo.badgeIcon}"></i> ${statusInfo.label}
            </span>
          </div>
        </div>

        <!-- FLIPKART / AMAZON LIVE DELIVERY STEPPER -->
        <div class="delivery-tracker-box">
          <div class="stepper-header-meta">
            <span style="font-weight: 700; color: #0f172a; font-size: 13.5px; display: flex; align-items: center; gap: 6px;">
              <i class="fa-solid fa-route" style="color: #2563eb;"></i> Live Delivery Progress
            </span>
            <span style="font-size: 12px; color: #64748b; font-weight: 600;">
              Destination: <strong style="color: #1e293b;">Pattan (193121)</strong>
            </span>
          </div>

          <div class="stepper-track-wrap">
            <div class="stepper-line-fill" style="width: ${statusInfo.percent}%;"></div>
            
            <!-- Step 1: Confirmed -->
            <div class="stepper-node ${s1Class}">
              <div class="node-icon"><i class="fa-solid fa-check"></i></div>
              <div class="node-title">${isCod ? 'Order Placed' : 'Confirmed'}</div>
              <div class="node-desc">${s1Desc}</div>
            </div>

            <!-- Step 2: Dispatched -->
            <div class="stepper-node ${s2Class}">
              <div class="node-icon"><i class="fa-solid fa-box"></i></div>
              <div class="node-title">Dispatched</div>
              <div class="node-desc">${s2Desc}</div>
            </div>

            <!-- Step 3: Out for Delivery -->
            <div class="stepper-node ${s3Class}">
              <div class="node-icon"><i class="fa-solid fa-truck-fast"></i></div>
              <div class="node-title">Out for Delivery</div>
              <div class="node-desc">${s3Desc}</div>
            </div>

            <!-- Step 4: Delivered -->
            <div class="stepper-node ${s4Class}">
              <div class="node-icon"><i class="fa-solid fa-house-chimney-check"></i></div>
              <div class="node-title">Delivered</div>
              <div class="node-desc">${s4Desc}</div>
            </div>
          </div>
          
          <div style="margin-top: 14px; padding-top: 10px; border-top: 1px dashed #e2e8f0; font-size: 12px; color: #475569; display: flex; align-items: center; gap: 6px;">
            <i class="fa-solid fa-circle-info" style="color: ${isCod ? '#b45309' : '#2563eb'};"></i>
            <span>${statusInfo.summaryText}</span>
          </div>
        </div>

        <!-- Order Body -->
        <div style="display: flex; justify-content: space-between; align-items: start; gap: 20px; flex-wrap: wrap; margin-top: 16px;">
          <div style="display: flex; gap: 16px; align-items: flex-start; flex: 1; min-width: 250px;">
            ${orderImgSrc ? `<img src="${orderImgSrc}" alt="${order.product}" style="width: 65px; height: 85px; object-fit: cover; border-radius: 8px; border: 1px solid #e2e8f0; flex-shrink: 0; box-shadow: 0 2px 8px rgba(0,0,0,0.06);" loading="eager">` : ''}
            <div>
            <h4 style="font-size: 16px; font-weight: 700; color: #1e293b; margin: 0 0 8px;">${order.product}</h4>
            <div style="font-size: 13px; color: #64748b; line-height: 1.6;">
              <p style="margin: 0;"><strong>Recipient:</strong> ${(order.name && !order.name.match(/^[6789]\d{9}$/)) ? order.name : 'Student'} (${getValidCustomerPhone(order) || order.phone || 'Contact via WhatsApp'})</p>
              <p style="margin: 4px 0 0;"><strong>Address:</strong> ${order.address}</p>
            </div>
            ${isCod ? `
              <div style="margin-top: 10px; font-size: 11.5px; color: #b45309; background: #fef3c7; border: 1px solid #fde68a; padding: 5px 12px; border-radius: 6px; display: inline-flex; align-items: center; gap: 6px; font-weight: 700;">
                <i class="fa-solid fa-hand-holding-dollar"></i> Payment Method: <strong>Cash on Delivery (Pay at Doorstep)</strong>
              </div>
            ` : `
              <div style="margin-top: 10px; font-size: 11.5px; color: #2563eb; background: #eff6ff; border: 1px solid #bfdbfe; padding: 5px 12px; border-radius: 6px; display: inline-flex; align-items: center; gap: 6px;">
                <i class="fa-solid fa-circle-check"></i> Payment: <strong>Prepaid Online (${order.txnId || 'PAID'})</strong>
              </div>
            `}
            ${(!isOwner && !isLocked) ? `
              <div style="margin-top: 8px; font-size: 12px; color: #1e3a8a; background: #eff6ff; border: 1.5px dashed #3b82f6; padding: 5px 12px; border-radius: 8px; display: inline-flex; align-items: center; gap: 8px;">
                <span style="font-size: 14px;">🔐</span>
                <span>Delivery OTP: <strong style="font-size: 15px; letter-spacing: 2px; color: #1d4ed8; font-family: monospace;">${getOrderDeliveryOtp(order)}</strong> <span style="font-size: 10.5px; color: #64748b; font-weight: 600;">(Share with Wishmaster upon doorstep delivery)</span></span>
              </div>
            ` : ''}
            </div>
          </div>

          <div style="text-align: right; min-width: 140px;">
            <div style="font-size: 12px; color: #64748b; font-weight: 600;">${isCod ? 'To Collect (COD)' : 'Total Paid'}</div>
            <div style="font-size: 24px; font-weight: 800; color: #0f172a; margin-top: 2px;">₹${order.amount}</div>
            ${isCod ? `
              <span style="font-size: 11px; color: #b45309; font-weight: 800; background: #fef3c7; padding: 3px 8px; border-radius: 4px; border: 1px solid #fde68a;">Cash on Delivery</span>
            ` : `
              <span style="font-size: 11px; color: #16a34a; font-weight: 700; background: #f0fdf4; padding: 2px 8px; border-radius: 4px;">Prepaid Online</span>
            `}
          </div>
        </div>

        <!-- Order Action Footer -->
        <div style="border-top: 1px solid #f1f5f9; margin-top: 18px; padding-top: 14px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
          <button type="button" onclick="printOrderReceipt('${safeOrderId}')" style="background: #f1f5f9; color: #1e293b; border: 1px solid #e2e8f0; padding: 8px 14px; border-radius: 8px; font-size: 13px; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; cursor: pointer;">
            <i class="fa-solid fa-file-invoice" style="color: #2563eb;"></i> View &amp; Print Receipt
          </button>
          
          <a href="https://wa.me/919622605714?text=${waMessage}" target="_blank" rel="noopener" style="background: #25d366; color: white; text-decoration: none; padding: 8px 16px; border-radius: 8px; font-size: 13px; font-weight: 700; display: inline-flex; align-items: center; gap: 8px; box-shadow: 0 2px 8px rgba(37,211,102,0.3);">
            <i class="fa-brands fa-whatsapp" style="font-size: 16px;"></i> Track with WhatsApp Support
          </a>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

// --- PRINTABLE TAX INVOICE & RECEIPT MODAL ---
function ensureReceiptModalExists() {
  let modal = document.getElementById('orderReceiptModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'orderReceiptModal';
    modal.className = 'scanner-modal-backdrop';
    modal.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,0.7); backdrop-filter:blur(4px); z-index:99999; display:none; align-items:center; justify-content:center; padding:16px; box-sizing:border-box;';
    modal.onclick = function(e) { if(e.target === modal) closeReceiptModal(); };
    modal.innerHTML = `
      <div style="background:white; border-radius:16px; max-width:620px; width:100%; max-height:90vh; overflow-y:auto; padding:24px; box-shadow:0 25px 50px -12px rgba(0,0,0,0.25); position:relative; box-sizing:border-box;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; border-bottom:1px solid #e2e8f0; padding-bottom:12px;">
          <div style="display:flex; align-items:center; gap:8px;">
            <span style="font-size:20px; color:#2563eb;"><i class="fa-solid fa-receipt"></i></span>
            <h3 style="margin:0; font-size:16px; font-weight:800; color:#0f172a;">Official Order Invoice / Receipt</h3>
          </div>
          <button type="button" onclick="closeReceiptModal()" style="background:#f1f5f9; color:#475569; width:32px; height:32px; border-radius:50%; border:none; font-size:20px; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center;">&times;</button>
        </div>
        <div id="printableReceiptArea"></div>
        <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:18px; border-top:1px solid #f1f5f9; padding-top:14px; flex-wrap:wrap;">
          <button type="button" onclick="closeReceiptModal()" style="background:#f1f5f9; color:#475569; border:none; padding:9px 16px; border-radius:8px; font-weight:700; font-size:13px; cursor:pointer;">Close</button>
          <button type="button" onclick="triggerPrintReceipt()" style="background:#2563eb; color:white; border:none; padding:9px 20px; border-radius:8px; font-weight:700; font-size:13px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; box-shadow:0 2px 8px rgba(37,99,235,0.3);">
            <i class="fa-solid fa-print"></i> Print / Download PDF
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }
  return modal;
}

function printOrderReceipt(orderId) {
  const modal = ensureReceiptModalExists();
  const orders = getOrders();
  const targetId = String(orderId || '').trim().toUpperCase();
  const order = orders.find(o => {
    const oId = String(o.orderId || '').trim().toUpperCase();
    const tId = String(o.txnId || '').trim().toUpperCase();
    return oId === targetId || tId === targetId || oId.includes(targetId);
  }) || orders[0];
  if (!order) {
    if (typeof showToast === 'function') showToast("⚠️ Order receipt not found.");
    return;
  }

  const printableArea = document.getElementById('printableReceiptArea');
  if (!printableArea) return;

  const isCod = isCodOrder(order);
  const cleanAmount = parseFloat(order.amount) || 0;
  const itemSubtotal = Math.max(0, cleanAmount - 5);

  printableArea.innerHTML = `
    <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #000; line-height: 1.35; padding: 14px; background: white; box-sizing: border-box;">
      <!-- Top Title & Logo Row -->
      <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 12px;">
        <h1 style="font-size: 26px; font-weight: 900; margin: 0; letter-spacing: -0.5px; color: #000;">TAX INVOICE</h1>
        <div style="display: flex; align-items: center; gap: 6px; font-size: 22px; font-weight: 900; color: #000;">
          <span>JK STUDY HUB</span>
          <span style="color: #f59e0b;"><i class="fa-solid fa-bolt"></i></span>
        </div>
      </div>

      <!-- 3-Column Meta Block -->
      <div style="display: grid; grid-template-columns: 1.2fr 1fr 1.2fr; gap: 12px; font-size: 11px; border-bottom: 2px solid #000; padding-bottom: 12px; margin-bottom: 12px;">
        <!-- Left: Supplier Info -->
        <div style="border-right: 1px solid #cbd5e1; padding-right: 10px;">
          <p style="margin: 0 0 3px;"><strong>Supplier Name:</strong> JK STUDY HUB ENTERPRISES</p>
          <p style="margin: 0 0 3px;"><strong>Address:</strong> Main Hub, Khamday Mohalla, Pattan, Baramulla, Jammu & Kashmir – 193121</p>
          <p style="margin: 0 0 3px;"><strong>State Code:</strong> JAMMU & KASHMIR, 01</p>
          <p style="margin: 0 0 3px;"><strong>Phone No.:</strong> 9622605714</p>
          <p style="margin: 0 0 3px;"><strong>GSTIN No.:</strong> 01AABCS9622K1Z9</p>
          <p style="margin: 0 0 3px;"><strong>Website:</strong> jkstudyhub.online</p>
          <p style="margin: 0;"><strong>Email:</strong> info.jkstudyhub@gmail.com</p>
        </div>

        <!-- Middle: Invoice Details -->
        <div style="border-right: 1px solid #cbd5e1; padding-right: 10px;">
          <p style="margin: 0 0 4px;"><strong>Invoice No. :</strong> JK/26-27/${order.orderId ? order.orderId.slice(-6) : '397276'}</p>
          <p style="margin: 0 0 4px;"><strong>Invoice Date :</strong> ${order.date || 'Today'}</p>
          <p style="margin: 0 0 4px;"><strong>Order No. :</strong> ${order.orderId}</p>
          <p style="margin: 0 0 4px;"><strong>Order Date :</strong> ${order.date || 'Today'}</p>
          <p style="margin: 0;"><strong>Payment Method :</strong> ${isCod ? 'Cash on Delivery' : 'Prepaid Online'}</p>
        </div>

        <!-- Right: Customer Details -->
        <div>
          <p style="margin: 0 0 3px;"><strong>Customer Name:</strong> ${order.name || 'Student'}</p>
          <p style="margin: 0 0 3px;"><strong>Billing/Shipping Address:</strong> ${order.address || 'Baramulla, Jammu and Kashmir'}</p>
          <p style="margin: 0 0 3px;"><strong>Customer Pincode:</strong> 193121</p>
          <p style="margin: 0 0 3px;"><strong>Customer Phone No.:</strong> +91 ${order.phone || 'N/A'}</p>
          <p style="margin: 0;"><strong>Place of Supply:</strong> Jammu and Kashmir, 01</p>
        </div>
      </div>

      <!-- Line Items Table -->
      <table style="width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 12px;">
        <thead>
          <tr style="border-bottom: 1.5px solid #000; border-top: 1.5px solid #000;">
            <th style="padding: 6px 4px; text-align: left;">Product Description</th>
            <th style="padding: 6px 4px; text-align: right;">Gross Amount</th>
            <th style="padding: 6px 4px; text-align: center;">Qty</th>
            <th style="padding: 6px 4px; text-align: right;">Discount</th>
            <th style="padding: 6px 4px; text-align: right;">Net Amount</th>
            <th style="padding: 6px 4px; text-align: center;">Tax Rate</th>
            <th style="padding: 6px 4px; text-align: center;">Tax Type</th>
            <th style="padding: 6px 4px; text-align: right;">Tax Amount</th>
            <th style="padding: 6px 4px; text-align: right;">Total</th>
          </tr>
        </thead>
        <tbody>
          <tr style="border-bottom: 1px solid #e2e8f0;">
            <td style="padding: 8px 4px; font-weight: 600;">
              ${order.product}
              <div style="font-size: 9.5px; color: #64748b; font-weight: normal;">SKU: JK-STU-${order.orderId ? order.orderId.slice(-4) : '2026'} | HSN: 49011010</div>
            </td>
            <td style="padding: 8px 4px; text-align: right;">${itemSubtotal.toFixed(2)}</td>
            <td style="padding: 8px 4px; text-align: center;">1</td>
            <td style="padding: 8px 4px; text-align: right;">0.00</td>
            <td style="padding: 8px 4px; text-align: right;">${itemSubtotal.toFixed(2)}</td>
            <td style="padding: 8px 4px; text-align: center;">0%</td>
            <td style="padding: 8px 4px; text-align: center;">IGST</td>
            <td style="padding: 8px 4px; text-align: right;">0.00</td>
            <td style="padding: 8px 4px; text-align: right; font-weight: 700;">${itemSubtotal.toFixed(2)}</td>
          </tr>
          <tr style="border-bottom: 1px solid #e2e8f0; font-size: 10.5px; color: #475569;">
            <td style="padding: 6px 4px;">
              Kashmir Express Doorstep Handling &amp; Verification
              <div style="font-size: 9.5px; color: #64748b;">HSN: 996812</div>
            </td>
            <td style="padding: 6px 4px; text-align: right;">${(cleanAmount > itemSubtotal ? (cleanAmount - itemSubtotal) : 0).toFixed(2)}</td>
            <td style="padding: 6px 4px; text-align: center;">1</td>
            <td style="padding: 6px 4px; text-align: right;">0.00</td>
            <td style="padding: 6px 4px; text-align: right;">${(cleanAmount > itemSubtotal ? (cleanAmount - itemSubtotal) : 0).toFixed(2)}</td>
            <td style="padding: 6px 4px; text-align: center;">0%</td>
            <td style="padding: 6px 4px; text-align: center;">IGST</td>
            <td style="padding: 6px 4px; text-align: right;">0.00</td>
            <td style="padding: 6px 4px; text-align: right; font-weight: 700;">${(cleanAmount > itemSubtotal ? (cleanAmount - itemSubtotal) : 0).toFixed(2)}</td>
          </tr>
        </tbody>
      </table>

      <!-- Totals Block -->
      <div style="display: flex; justify-content: flex-end; margin-bottom: 16px;">
        <div style="width: 240px; font-size: 12px;">
          <div style="display: flex; justify-content: space-between; padding: 3px 0;">
            <span>Sub Total :</span>
            <span style="font-weight: 600;">Rs ${order.amount}</span>
          </div>
          <div style="display: flex; justify-content: space-between; padding: 3px 0;">
            <span>IGST :</span>
            <span style="font-weight: 600;">Rs 0.00</span>
          </div>
          <div style="display: flex; justify-content: space-between; padding: 6px 0; border-top: 1.5px solid #000; font-size: 15px; font-weight: 900;">
            <span>Grand Total :</span>
            <span>Rs ${order.amount}</span>
          </div>
        </div>
      </div>

      <!-- Legal Disclaimer & Terms -->
      <div style="font-size: 9.5px; color: #334155; line-height: 1.45; border-bottom: 1px solid #cbd5e1; padding-bottom: 10px; margin-bottom: 14px;">
        <p style="margin: 0 0 2px;">a) Please retain this invoice and the Manufacturer Box / Parcel for your records.</p>
        <p style="margin: 0 0 2px;">b) The products included in this shipment are intended for student and academic use and should not be used for unauthorized resale.</p>
        <p style="margin: 0 0 2px;">c) Our student policy allows 24-48 hr replacements for any print defect. Contact info.jkstudyhub@gmail.com.</p>
        <p style="margin: 0;">d) Your feedback and queries are important to us. Reach out to our Pattan desk at +91 9622605714.</p>
      </div>

      <!-- Invoicing Company Signature Block -->
      <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 16px;">
        <div style="font-size: 11px;">
          <span style="font-weight: 700;">This is a computer generated Invoice</span>
        </div>
        <div style="text-align: right; font-size: 11px;">
          <div style="font-weight: 700; margin-bottom: 25px;">Invoicing Company<br>JK STUDY HUB ENTERPRISES</div>
          <div style="border-top: 1px solid #000; padding-top: 4px; font-weight: 800;">Authorized Signature</div>
        </div>
      </div>

      <!-- Got Questions Footer Bar -->
      <div style="border: 1px solid #000; display: flex; font-size: 11.5px; font-weight: 700;">
        <div style="flex: 1; padding: 6px 12px; border-right: 1px solid #000; text-align: center;">Got questions?</div>
        <div style="flex: 1; padding: 6px 12px; text-align: center;">info.jkstudyhub@gmail.com</div>
      </div>
    </div>
  `;

  modal.style.display = 'flex';
}

function triggerPrintReceipt() {
  const printableArea = document.getElementById('printableReceiptArea');
  if (!printableArea) return;

  const printWindow = window.open('', '_blank');
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Receipt - JK Study Hub</title>
      <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
      <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
      <style>
        body { font-family: 'Plus Jakarta Sans', sans-serif; padding: 30px; margin: 0; background: #fff; }
        @media print {
          body { padding: 0; }
        }
      </style>
    </head>
    <body>
      ${printableArea.innerHTML}
    </body>
    </html>
  `);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
  }, 400);
}

function closeReceiptModal() {
  const modal = document.getElementById('orderReceiptModal');
  if (modal) modal.style.display = 'none';
}

// ============================================================================
// PARCEL SHIPPING & PACKAGING LABEL SYSTEM (AMAZON / FLIPKART STYLE)
// Pure Client-Side Code-128 SVG Barcode + Scannable QR Code Generator
// ============================================================================
const CODE128_PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112"
];

function generateCode128Svg(text, barHeight = 65, moduleWidth = 2) {
  const safeText = String(text || 'ORD-000000').trim();
  let codes = [104];
  let checksum = 104;

  for (let i = 0; i < safeText.length; i++) {
    let charCode = safeText.charCodeAt(i);
    let val = charCode - 32;
    if (val < 0 || val > 95) val = 0;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106);

  const quietZone = 20;
  let x = quietZone;
  let rects = [];

  for (let code of codes) {
    let pattern = CODE128_PATTERNS[code] || CODE128_PATTERNS[0];
    for (let p = 0; p < pattern.length; p++) {
      let width = parseInt(pattern[p], 10) * moduleWidth;
      if (p % 2 === 0) {
        rects.push(`<rect x="${x}" y="0" width="${width}" height="${barHeight}" fill="#000000" />`);
      }
      x += width;
    }
  }
  const totalWidth = x + quietZone;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${barHeight}" width="${totalWidth}" height="${barHeight}" style="max-width:100%; height:auto; display:block; margin:0 auto; shape-rendering:crispEdges;">${rects.join('')}</svg>`;
}

function renderQrCodeIntoContainer(container, text, size = 75) {
  if (!container) return;
  container.innerHTML = '';
  
  if (typeof QRCode === 'function') {
    try {
      new QRCode(container, {
        text: text,
        width: size,
        height: size,
        colorDark: "#000000",
        colorLight: "#ffffff",
        correctLevel: (typeof QRCode.CorrectLevel !== 'undefined') ? QRCode.CorrectLevel.M : 0
      });
      return;
    } catch (e) {
      console.warn("QRCodeJS instance notice:", e);
    }
  }

  // Fallback to high-resolution QR service
  const img = document.createElement('img');
  img.src = `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(text)}&margin=1`;
  img.alt = 'QR Tracking Code';
  img.style.width = size + 'px';
  img.style.height = size + 'px';
  img.style.display = 'block';
  img.style.objectFit = 'contain';
  container.appendChild(img);
}

function findOrderInStore(rawId) {
  if (!rawId) return null;
  const clean = extractOrderIdFromScan(rawId);
  const cleanUpper = clean.toUpperCase();
  const rawUpper = String(rawId).trim().toUpperCase();
  const all = getOrders();

  let match = all.find(o => {
    const oId = String(o.orderId || '').trim().toUpperCase();
    const tId = String(o.txnId || '').trim().toUpperCase();
    return oId === cleanUpper || oId === rawUpper || (tId && (tId === cleanUpper || tId === rawUpper));
  });

  if (!match) {
    match = all.find(o => {
      const oId = String(o.orderId || '').trim().toUpperCase();
      return (oId && (cleanUpper.includes(oId) || oId.includes(cleanUpper)));
    });
  }

  return match || null;
}

function openShippingLabelModal(orderId) {
  const user = getCurrentUser();
  const isOwner = (typeof isStrictStoreOwner === 'function' && isStrictStoreOwner(user));
  if (!isOwner) {
    showToast('🔒 Shipping labels can only be generated by the Store Owner.');
    return;
  }

  const order = findOrderInStore(orderId);
  if (!order) {
    showToast('⚠️ Order not found in store database.');
    return;
  }

  const printArea = document.getElementById('shippingLabelPrintArea');
  const modal = document.getElementById('shippingLabelModal');
  if (!printArea || !modal) return;

  const customerName = (order.name && !order.name.match(/^[6789]\d{9}$/)) ? order.name : 'Valued Student';
  const customerPhone = getValidCustomerPhone(order) || order.phone || '9622605714';
  const customerAddress = order.address || 'Delivery Address, Pattan Hub, Dist. Baramulla, J&K';
  
  const pinMatch = String(customerAddress).match(/\b(19\d{4})\b/);
  const pincode = pinMatch ? pinMatch[1] : '193121';

  const isCod = isCodOrder(order);
  const barcodeSvg = generateCode128Svg(order.orderId, 64, 2);
  const qrUrl = `https://jkstudyhub.online/account.html#orders?id=${encodeURIComponent(order.orderId)}`;
  const awbNumber = 'JKSH' + (String(order.orderId).replace(/\D/g,'').slice(-6) || '193121');
  const orderDate = order.date || new Date().toLocaleDateString('en-IN');

  printArea.innerHTML = `
    <div class="shipping-label-sheet">
      <!-- Top Bar: Logistics Header -->
      <div style="border-bottom: 2px solid #000; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; background: #fff;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="font-size: 20px;">📦</span>
          <div>
            <div style="font-size: 15px; font-weight: 900; letter-spacing: 0.5px; text-transform: uppercase;">JK STUDY HUB LOGISTICS</div>
            <div style="font-size: 10px; font-weight: 700; color: #333; text-transform: uppercase;">Express Surface &amp; Parcel Dispatch</div>
          </div>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 13px; font-weight: 900; border: 1.5px solid #000; padding: 2px 8px; display: inline-block;">ROUTE: KMR-193</div>
          <div style="font-size: 10px; font-weight: 600; margin-top: 2px;">DISPATCH: ${orderDate}</div>
        </div>
      </div>

      <!-- Primary Barcode Section -->
      <div style="border-bottom: 2px solid #000; padding: 12px 10px; text-align: center; background: #fff;">
        <div style="display: flex; justify-content: center; margin-bottom: 4px;">
          ${barcodeSvg}
        </div>
        <div style="font-family: monospace; font-size: 14px; font-weight: 900; letter-spacing: 2px;">* ${order.orderId} *</div>
        <div style="display: flex; justify-content: space-between; font-size: 10px; font-weight: 700; margin-top: 4px; padding: 0 10px; color: #222;">
          <span>AWB: ${awbNumber}</span>
          <span>HUB: BARAMULLA / PATTAN</span>
        </div>
      </div>

      <!-- Payment Status Banner (PREPAID vs COD) -->
      <div style="border-bottom: 2px solid #000; padding: 8px 12px; text-align: center; ${isCod ? 'background: #000; color: #fff;' : 'background: #f1f5f9; color: #000;'}">
        ${isCod ? `
          <div style="font-size: 16px; font-weight: 900; letter-spacing: 1px;">CASH ON DELIVERY (COD)</div>
          <div style="font-size: 15px; font-weight: 900; margin-top: 2px;">COLLECT CASH: ₹${order.amount || 0}</div>
          <div style="font-size: 10px; font-weight: 700; margin-top: 2px; letter-spacing: 0.5px;">⚠️ COLLECT EXACT AMOUNT BEFORE OPENING PACKAGE</div>
        ` : `
          <div style="font-size: 15px; font-weight: 900; letter-spacing: 1px;">PREPAID — DO NOT COLLECT CASH</div>
          <div style="font-size: 12px; font-weight: 700; margin-top: 2px;">AMOUNT PAID: ₹${order.amount || 0} • VERIFIED ONLINE</div>
          <div style="font-size: 9.5px; font-weight: 600; color: #475569; margin-top: 1px;">Payment ID: ${order.txnId || 'VERIFIED'}</div>
        `}
      </div>

      <!-- Address Section: SHIP TO (Consignee) & SHIP FROM (Shipper) -->
      <div style="display: grid; grid-template-columns: 1.4fr 1fr; border-bottom: 2px solid #000;">
        <!-- Ship To -->
        <div style="padding: 10px 12px; border-right: 2px solid #000; background: #fff;">
          <div style="font-size: 10px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px; border-bottom: 1px solid #ccc; padding-bottom: 2px;">DELIVER TO (CONSIGNEE):</div>
          <div style="font-size: 14px; font-weight: 900; color: #000; line-height: 1.2;">${customerName}</div>
          <div style="font-size: 12px; font-weight: 800; color: #000; margin-top: 3px;">TEL: +91 ${customerPhone}</div>
          <div style="font-size: 11px; font-weight: 600; color: #111; line-height: 1.4; margin-top: 4px; word-break: break-word;">${customerAddress}</div>
          <div style="margin-top: 8px; padding-top: 4px; border-top: 1px dashed #000;">
            <span style="font-size: 11px; font-weight: 900;">PIN: </span>
            <span style="font-size: 20px; font-weight: 900; letter-spacing: 1px;">${pincode}</span>
          </div>
        </div>

        <!-- Ship From -->
        <div style="padding: 10px 12px; background: #fff;">
          <div style="font-size: 10px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px; border-bottom: 1px solid #ccc; padding-bottom: 2px;">SHIPPER (RETURN TO):</div>
          <div style="font-size: 12px; font-weight: 900; color: #000; line-height: 1.2;">JK STUDY HUB LOGISTICS</div>
          <div style="font-size: 10.5px; font-weight: 600; color: #222; margin-top: 3px; line-height: 1.3;">
            Fulfillment Center, Main Market, Pattan, Dist. Baramulla<br>
            Jammu &amp; Kashmir - 193121
          </div>
          <div style="font-size: 11px; font-weight: 800; margin-top: 4px;">HELPLINE: +91 9622605714</div>
          <div style="margin-top: 8px; font-size: 9px; font-weight: 700; border: 1px solid #000; padding: 2px 4px; display: inline-block;">
            ORIGIN PIN: 193121
          </div>
        </div>
      </div>

      <!-- Items and Package Contents -->
      <div style="border-bottom: 2px solid #000; padding: 8px 12px; background: #fff;">
        <div style="display: flex; justify-content: space-between; font-size: 10px; font-weight: 900; text-transform: uppercase; border-bottom: 1px solid #000; padding-bottom: 3px; margin-bottom: 4px;">
          <span style="flex: 2;">ITEM DESCRIPTION</span>
          <span style="flex: 0.5; text-align: center;">QTY</span>
          <span style="flex: 0.8; text-align: right;">TOTAL VALUE</span>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 11.5px; font-weight: 700; line-height: 1.3;">
          <span style="flex: 2; word-break: break-word;">${order.product}</span>
          <span style="flex: 0.5; text-align: center;">1</span>
          <span style="flex: 0.8; text-align: right;">₹${order.amount || 0}</span>
        </div>
        <div style="font-size: 9px; font-weight: 700; color: #444; margin-top: 6px; text-transform: uppercase; letter-spacing: 0.3px;">
          NATURE: EDUCATIONAL BOOKS / STUDY NOTES • HANDLE WITH CARE • KEEP DRY
        </div>
      </div>

      <!-- Footer with QR Code and Dispatch Stamp -->
      <div style="padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px; background: #fff;">
        <div style="display: flex; align-items: center; gap: 10px;">
          <div id="shippingLabelQrWrap" style="width: 75px; height: 75px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; border: 1px solid #000; padding: 2px;">
          </div>
          <div>
            <div style="font-size: 9.5px; font-weight: 900; text-transform: uppercase;">SCAN FOR REAL-TIME TRACKING</div>
            <div style="font-size: 8.5px; font-weight: 600; color: #333; line-height: 1.3; max-width: 170px; margin-top: 2px;">
              Scan with mobile camera or scanner to verify parcel authenticity &amp; update live delivery status.
            </div>
          </div>
        </div>
        <div style="text-align: center; border: 1.5px dashed #000; padding: 6px 10px; border-radius: 4px; min-width: 110px;">
          <div style="font-size: 8.5px; font-weight: 900; letter-spacing: 0.5px;">JK STUDY HUB</div>
          <div style="font-size: 10px; font-weight: 900; color: #000; margin: 2px 0;">VERIFIED DISPATCH</div>
          <div style="font-size: 8px; font-weight: 700; color: #555;">AUTH. SIGNATORY</div>
        </div>
      </div>
    </div>

    <!-- BONUS PRINTABLE STUDY BOOKMARK (Cut & Place inside student book package) -->
    <div style="margin-top: 14px; border: 2px dashed #475569; border-radius: 8px; padding: 12px 16px; background: #fff; page-break-inside: avoid;">
      <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1.5px solid #0f172a; padding-bottom: 6px; margin-bottom: 8px;">
        <div style="display: flex; align-items: center; gap: 6px;">
          <span style="font-size: 18px;">🔖</span>
          <span style="font-size: 12px; font-weight: 900; letter-spacing: 1px; color: #0f172a; text-transform: uppercase;">BONUS STUDY BOOKMARK • JK STUDY HUB</span>
        </div>
        <span style="font-size: 10px; font-weight: 700; color: #64748b; border: 1px dashed #94a3b8; padding: 2px 6px; border-radius: 4px;">✂️ Cut &amp; slip inside book</span>
      </div>
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px;">
        <div style="flex: 1;">
          <div style="font-size: 13px; font-weight: 800; color: #1e3a8a; font-style: italic;">"Discipline is choosing between what you want now, and what you want most."</div>
          <div style="font-size: 10.5px; color: #334155; margin-top: 4px; font-weight: 600;">Thank you for studying with JK Study Hub! Enjoy your notes &amp; syllabus books.</div>
          <div style="font-size: 10px; color: #059669; font-weight: 700; margin-top: 3px;">WhatsApp VIP Student Community: +91 9622605714</div>
        </div>
        <div style="border: 1px solid #0f172a; padding: 4px 8px; text-align: center; border-radius: 4px; min-width: 90px; background: #f8fafc;">
          <div style="font-size: 9px; font-weight: 800; color: #0f172a;">JK STUDY HUB</div>
          <div style="font-size: 18px;">📚</div>
          <div style="font-size: 8px; font-weight: 700; color: #64748b;">KASHMIR #1</div>
        </div>
      </div>
    </div>
  `;

  setTimeout(() => {
    const qrContainer = document.getElementById('shippingLabelQrWrap');
    if (qrContainer) {
      renderQrCodeIntoContainer(qrContainer, qrUrl, 70);
    }
  }, 50);

  modal.style.display = 'flex';
}

function printShippingLabel() {
  window.print();
}

function closeShippingLabelModal() {
  const modal = document.getElementById('shippingLabelModal');
  if (modal) modal.style.display = 'none';
}

// ============================================================================
// DAILY CASH SUMMARY & HANDOVER RECONCILIATION MODAL (Flipkart Logistics EOD)
// Tracks pending COD cash in transit, collected cash from delivered orders & prepaid items
// ============================================================================
function openDailyCashSummaryModal() {
  const user = getCurrentUser();
  const isOwner = (typeof isStrictStoreOwner === 'function' && isStrictStoreOwner(user));
  if (!isOwner) {
    showToast('🔒 Cash summary is accessible only by the Store Owner.');
    return;
  }

  const modal = document.getElementById('dailyCashSummaryModal');
  const printArea = document.getElementById('dailyCashSummaryContent');
  if (!modal || !printArea) return;

  const orders = getOrders();
  let codCollected = 0;
  let codPending = 0;
  let codDeliveredCount = 0;
  let codPendingCount = 0;
  let prepaidCount = 0;
  let prepaidTotal = 0;

  let breakdownRowsHtml = '';

  orders.forEach(o => {
    const isCod = isCodOrder(o);
    const amount = Number(o.amount) || 0;
    const status = String(o.status || '').toLowerCase();
    const isDelivered = status.includes('deliver');
    const isCancelled = status.includes('cancel');

    if (isCancelled) return;

    if (isCod) {
      if (isDelivered) {
        codCollected += amount;
        codDeliveredCount++;
        breakdownRowsHtml += `
          <tr style="border-bottom: 1px solid #f1f5f9;">
            <td style="padding: 8px 10px; font-family: monospace; font-weight: 700;">${o.orderId}</td>
            <td style="padding: 8px 10px;">${o.name || 'Student'}</td>
            <td style="padding: 8px 10px; color: #16a34a; font-weight: 700;">₹${amount}</td>
            <td style="padding: 8px 10px;"><span style="background: #f0fdf4; color: #16a34a; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">Collected</span></td>
          </tr>
        `;
      } else {
        codPending += amount;
        codPendingCount++;
        breakdownRowsHtml += `
          <tr style="border-bottom: 1px solid #f1f5f9;">
            <td style="padding: 8px 10px; font-family: monospace; font-weight: 700;">${o.orderId}</td>
            <td style="padding: 8px 10px;">${o.name || 'Student'}</td>
            <td style="padding: 8px 10px; color: #b45309; font-weight: 700;">₹${amount}</td>
            <td style="padding: 8px 10px;"><span style="background: #fef3c7; color: #b45309; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 700;">Out with Boy</span></td>
          </tr>
        `;
      }
    } else {
      prepaidTotal += amount;
      prepaidCount++;
    }
  });

  const todayStr = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  printArea.innerHTML = `
    <div>
      <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 16px;">
        <div>
          <div style="font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">EOD LOGISTICS RECONCILIATION</div>
          <h3 style="margin: 2px 0 0; font-size: 18px; font-weight: 900; color: #0f172a;">Daily Cash Summary &amp; Handover</h3>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 12px; font-weight: 700; color: #1e293b;">${todayStr}</div>
          <div style="font-size: 11px; color: #64748b;">Hub: Pattan (193121)</div>
        </div>
      </div>

      <!-- Quick KPI Metric Cards -->
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 12px; margin-bottom: 20px;">
        <div style="background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 10px; padding: 12px; text-align: center;">
          <div style="font-size: 11.5px; font-weight: 700; color: #166534;">💵 Cash to Collect Handover</div>
          <div style="font-size: 22px; font-weight: 900; color: #15803d; margin: 4px 0;">₹${codCollected}</div>
          <div style="font-size: 11px; color: #166534;">${codDeliveredCount} parcels delivered</div>
        </div>

        <div style="background: #fefce8; border: 1.5px solid #fef08a; border-radius: 10px; padding: 12px; text-align: center;">
          <div style="font-size: 11.5px; font-weight: 700; color: #854d0e;">🚚 Cash In-Transit (Pending)</div>
          <div style="font-size: 22px; font-weight: 900; color: #d97706; margin: 4px 0;">₹${codPending}</div>
          <div style="font-size: 11px; color: #854d0e;">${codPendingCount} parcels on route</div>
        </div>

        <div style="background: #eff6ff; border: 1.5px solid #bfdbfe; border-radius: 10px; padding: 12px; text-align: center;">
          <div style="font-size: 11.5px; font-weight: 700; color: #1e40af;">💳 Prepaid Bank Settled</div>
          <div style="font-size: 22px; font-weight: 900; color: #2563eb; margin: 4px 0;">₹${prepaidTotal}</div>
          <div style="font-size: 11px; color: #1e40af;">${prepaidCount} orders via UPI/Card</div>
        </div>
      </div>

      <!-- Itemized COD Audit Table -->
      <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; margin-bottom: 20px;">
        <div style="background: #f8fafc; padding: 10px 14px; font-size: 12px; font-weight: 800; color: #334155; border-bottom: 1px solid #e2e8f0;">
          Itemized COD Parcel Ledger
        </div>
        <table style="width: 100%; border-collapse: collapse; font-size: 12px; text-align: left;">
          <thead>
            <tr style="background: #f1f5f9; color: #475569; font-size: 11px; text-transform: uppercase;">
              <th style="padding: 8px 10px;">Order ID</th>
              <th style="padding: 8px 10px;">Recipient</th>
              <th style="padding: 8px 10px;">Amount</th>
              <th style="padding: 8px 10px;">Cash Status</th>
            </tr>
          </thead>
          <tbody>
            ${breakdownRowsHtml || '<tr><td colspan="4" style="text-align: center; padding: 16px; color: #94a3b8;">No COD orders on record today.</td></tr>'}
          </tbody>
        </table>
      </div>

      <!-- Formal Sign-Off Handover Slip for Delivery Boy & Store Owner -->
      <div style="border: 2px dashed #94a3b8; border-radius: 10px; padding: 14px; background: #fafafa; margin-bottom: 16px;">
        <div style="font-size: 12px; font-weight: 800; color: #0f172a; margin-bottom: 8px;">Delivery Boy Cash Handover Acknowledgment</div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 25px; padding-top: 15px; border-top: 1px solid #e2e8f0;">
          <div style="text-align: center;">
            <div style="border-top: 1.5px solid #0f172a; padding-top: 4px; font-size: 11px; font-weight: 800; color: #334155;">Delivery Executive Signature</div>
            <div style="font-size: 10px; color: #64748b; margin-top: 2px;">(Cash handed over: ₹${codCollected})</div>
          </div>
          <div style="text-align: center;">
            <div style="border-top: 1.5px solid #0f172a; padding-top: 4px; font-size: 11px; font-weight: 800; color: #334155;">Store Owner / Hub Incharge</div>
            <div style="font-size: 10px; color: #64748b; margin-top: 2px;">(Cash verified &amp; deposited)</div>
          </div>
        </div>
      </div>
    </div>
  `;

  modal.style.display = 'flex';
}

function closeDailyCashSummaryModal() {
  const modal = document.getElementById('dailyCashSummaryModal');
  if (modal) modal.style.display = 'none';
}

function printDailyCashSummary() {
  window.print();
}

// ============================================================================
// STORE OWNER IN-APP CAMERA SCANNER
// Mobile & Desktop Camera Stream • BarcodeDetector & jsQR Fallback • Live Status Actions
// ============================================================================
let activeScannerStream = null;
let activeScannerTrack = null;
let currentScannerFacingMode = 'environment';
let isScannerDetecting = false;
let isTorchActive = false;

function playScanSuccessBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1320, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.22);
  } catch(e) {}
}

function extractOrderIdFromScan(raw) {
  if (!raw) return '';
  let str = String(raw).trim();
  
  // 1. If scanned content is a URL with id parameter
  const urlParamMatch = str.match(/[?&]id=([^&#\s]+)/i);
  if (urlParamMatch) {
    str = decodeURIComponent(urlParamMatch[1]).trim();
  }
  
  // 2. Strip bounding asterisks if scanned from barcode text representation: * ORD-123456 *
  str = str.replace(/^\*+|\*+$/g, '').trim();

  // 3. Extract order ID pattern: OD followed by digits, or ORD- followed by alphanumeric
  const odMatch = str.match(/\b(OD\d{6,}|ORD[-_]?[A-Za-z0-9]+)\b/i);
  if (odMatch) {
    return odMatch[1].toUpperCase();
  }

  // 4. Return trimmed clean upper string
  return str.toUpperCase();
}

function openAdminCameraScanner() {
  const user = getCurrentUser();
  const isOwner = (typeof isStrictStoreOwner === 'function' && isStrictStoreOwner(user));
  if (!isOwner) {
    showToast('🔒 Camera scanner is strictly restricted to the Store Owner.');
    return;
  }

  // Refresh orders from Google Sheets immediately in background so camera has freshest data
  syncOrdersWithGoogleSheet();

  const modal = document.getElementById('adminCameraScannerModal');
  if (!modal) return;
  modal.style.display = 'flex';

  const resCard = document.getElementById('adminScannedResultCard');
  if (resCard) resCard.style.display = 'none';
  const manualInput = document.getElementById('manualScannerInput');
  if (manualInput) manualInput.value = '';

  startScannerCamera(currentScannerFacingMode);
}

function closeAdminCameraScanner() {
  isScannerDetecting = false;
  if (activeScannerStream) {
    activeScannerStream.getTracks().forEach(t => t.stop());
    activeScannerStream = null;
    activeScannerTrack = null;
  }
  const modal = document.getElementById('adminCameraScannerModal');
  if (modal) modal.style.display = 'none';
}

function startScannerCamera(facingMode) {
  const video = document.getElementById('adminScannerVideo');
  const statusBadge = document.getElementById('scannerStatusBadge');
  if (!video) return;

  if (activeScannerStream) {
    activeScannerStream.getTracks().forEach(t => t.stop());
    activeScannerStream = null;
    activeScannerTrack = null;
  }

  if (statusBadge) {
    statusBadge.innerHTML = '<span class="live-pulse"></span> Initializing Camera...';
  }

  navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: { ideal: facingMode },
      width: { ideal: 1280 },
      height: { ideal: 720 }
    },
    audio: false
  }).then(stream => {
    activeScannerStream = stream;
    activeScannerTrack = stream.getVideoTracks()[0];
    video.srcObject = stream;
    video.setAttribute('playsinline', 'true');
    video.play();

    const torchBtn = document.getElementById('btnToggleTorch');
    if (torchBtn && activeScannerTrack && activeScannerTrack.getCapabilities) {
      try {
        const caps = activeScannerTrack.getCapabilities();
        if (caps.torch) {
          torchBtn.style.display = 'flex';
        } else {
          torchBtn.style.display = 'none';
        }
      } catch(e) {
        torchBtn.style.display = 'none';
      }
    }

    if (statusBadge) {
      statusBadge.innerHTML = '<span class="live-pulse"></span> Align Barcode inside frame';
    }

    isScannerDetecting = true;
    requestAnimationFrame(scanVideoFrameLoop);
  }).catch(err => {
    console.warn("Camera access warning:", err);
    if (statusBadge) {
      statusBadge.innerHTML = '⚠️ Camera unavailable. Enter Order ID below.';
    }
    const manualInput = document.getElementById('manualScannerInput');
    if (manualInput) manualInput.focus();
  });
}

function flipScannerCamera() {
  currentScannerFacingMode = (currentScannerFacingMode === 'environment') ? 'user' : 'environment';
  startScannerCamera(currentScannerFacingMode);
}

function toggleScannerTorch() {
  if (!activeScannerTrack || !activeScannerTrack.applyConstraints) return;
  isTorchActive = !isTorchActive;
  activeScannerTrack.applyConstraints({
    advanced: [{ torch: isTorchActive }]
  }).catch(() => {});
}

function scanVideoFrameLoop() {
  if (!isScannerDetecting) return;
  const video = document.getElementById('adminScannerVideo');
  if (!video || video.readyState !== video.HAVE_ENOUGH_DATA) {
    requestAnimationFrame(scanVideoFrameLoop);
    return;
  }

  if ('BarcodeDetector' in window) {
    try {
      const detector = new BarcodeDetector({ formats: ['code_128', 'qr_code', 'code_39', 'ean_13'] });
      detector.detect(video).then(barcodes => {
        if (barcodes && barcodes.length > 0) {
          handleScannedBarcodeValue(barcodes[0].rawValue);
        } else if (isScannerDetecting) {
          requestAnimationFrame(scanVideoFrameLoop);
        }
      }).catch(() => {
        if (isScannerDetecting) requestAnimationFrame(scanVideoFrameLoop);
      });
      return;
    } catch(e) {}
  }

  if (typeof jsQR === 'function') {
    const canvas = document.getElementById('adminScannerCanvas');
    if (canvas) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: "dontInvert" });
      if (code && code.data) {
        handleScannedBarcodeValue(code.data);
        return;
      }
    }
  }

  if (isScannerDetecting) {
    requestAnimationFrame(scanVideoFrameLoop);
  }
}

function renderScannedOrderCard(order) {
  const resCard = document.getElementById('adminScannedResultCard');
  if (!resCard || !order) return;

  const currentStatus = String(order.status || 'Confirmed').trim();
  const statusLower = currentStatus.toLowerCase();
  
  let statusBadgeBg = '#eff6ff';
  let statusBadgeColor = '#2563eb';
  if (statusLower.includes('deliver')) { statusBadgeBg = '#f0fdf4'; statusBadgeColor = '#16a34a'; }
  else if (statusLower.includes('cancel')) { statusBadgeBg = '#fef2f2'; statusBadgeColor = '#dc2626'; }
  else if (statusLower.includes('out') || statusLower.includes('way') || statusLower.includes('transit')) { statusBadgeBg = '#fefce8'; statusBadgeColor = '#854d0e'; }
  else if (statusLower.includes('dispatch') || statusLower.includes('ship')) { statusBadgeBg = '#f5f3ff'; statusBadgeColor = '#7c3aed'; }

  const customerName = (order.name && !order.name.match(/^[6789]\d{9}$/)) ? order.name : 'Student';
  const customerPhone = getValidCustomerPhone(order) || order.phone || 'N/A';

  const isDispatched = (statusLower === 'dispatched');
  const isShipped = (statusLower.includes('ship'));
  const isOnTheWay = (statusLower.includes('way') || statusLower.includes('transit'));
  const isOutForDelivery = (statusLower.includes('out'));
  const isDelivered = (statusLower.includes('deliver'));

  resCard.innerHTML = `
    <div>
      <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; border-bottom: 1px solid #f1f5f9; padding-bottom: 10px;">
        <div>
          <span style="font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase;">SCANNED PARCEL FOUND</span>
          <div style="font-family: monospace; font-size: 16px; font-weight: 900; color: #0f172a;">${order.orderId}</div>
        </div>
        <span style="background: ${statusBadgeBg}; color: ${statusBadgeColor}; padding: 4px 12px; border-radius: 20px; font-size: 12.5px; font-weight: 800; border: 1px solid ${statusBadgeColor}30;">
          ${order.status}
        </span>
      </div>

      <div style="font-size: 13px; color: #334155; margin-bottom: 14px; line-height: 1.5; background: #f8fafc; padding: 12px 14px; border-radius: 10px; border: 1px solid #e2e8f0;">
        <div><strong>Item:</strong> ${order.product} (₹${order.amount || 0})</div>
        <div style="margin-top: 4px;"><strong>Recipient:</strong> ${customerName} (+91 ${customerPhone})</div>
        <div style="margin-top: 4px; font-size: 12px; color: #64748b;"><strong>Address:</strong> ${order.address}</div>
        ${isCodOrder(order) 
          ? `<div style="margin-top: 8px; font-size: 12px; font-weight: 800; color: #b45309; background: #fef3c7; border: 1px solid #fde68a; padding: 6px 10px; border-radius: 6px; display: flex; align-items: center; gap: 6px;">
               <i class="fa-solid fa-hand-holding-dollar"></i> 💵 COD: Collect ₹${order.amount || 0} Cash at Doorstep
             </div>`
          : `<div style="margin-top: 8px; font-size: 12px; font-weight: 800; color: #166534; background: #f0fdf4; border: 1px solid #bbf7d0; padding: 6px 10px; border-radius: 6px; display: flex; align-items: center; gap: 6px;">
               <i class="fa-solid fa-circle-check"></i> 💳 Prepaid Order: ₹${order.amount || 0} Already Paid Online
             </div>`
        }

        <!-- 1-TAP DELIVERY ACTIONS: Wishmaster Suite (Call, Maps, Chat) -->
        <div style="display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap;">
          <a href="tel:${customerPhone}" style="flex: 1; min-width: 90px; background: #0284c7; color: white; text-decoration: none; padding: 7px 10px; border-radius: 6px; font-size: 12px; font-weight: 700; text-align: center; display: inline-flex; align-items: center; justify-content: center; gap: 5px;">
            <i class="fa-solid fa-phone"></i> Call
          </a>
          <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.address || 'Pattan, Baramulla')}" target="_blank" rel="noopener" style="flex: 1; min-width: 100px; background: #475569; color: white; text-decoration: none; padding: 7px 10px; border-radius: 6px; font-size: 12px; font-weight: 700; text-align: center; display: inline-flex; align-items: center; justify-content: center; gap: 5px;">
            <i class="fa-solid fa-location-arrow"></i> Navigate
          </a>
          <a href="https://wa.me/91${customerPhone}?text=${encodeURIComponent('Hi ' + customerName + ', I am from JK Study Hub Delivery team with your parcel (' + order.orderId + '). Are you available to receive it?')}" target="_blank" rel="noopener" style="flex: 1; min-width: 90px; background: #25d366; color: white; text-decoration: none; padding: 7px 10px; border-radius: 6px; font-size: 12px; font-weight: 700; text-align: center; display: inline-flex; align-items: center; justify-content: center; gap: 5px;">
            <i class="fa-brands fa-whatsapp"></i> Chat
          </a>
        </div>
      </div>

      <!-- WISHMASTER IN-CARD OTP HANDOVER VERIFICATION BOX -->
      <div style="background: ${isDelivered ? '#f0fdf4' : '#eff6ff'}; border: 1.5px solid ${isDelivered ? '#86efac' : '#93c5fd'}; border-radius: 10px; padding: 12px 14px; margin-bottom: 14px;">
        <div style="font-size: 12.5px; font-weight: 800; color: ${isDelivered ? '#166534' : '#1e40af'}; display: flex; align-items: center; justify-content: space-between;">
          <span><i class="fa-solid ${isDelivered ? 'fa-circle-check' : 'fa-shield-halved'}"></i> ${isDelivered ? 'Parcel Delivered & Handover Verified' : 'Doorstep Handover Verification'}</span>
          <span style="background: ${isDelivered ? '#dcfce7' : '#dbeafe'}; color: ${isDelivered ? '#15803d' : '#1e40af'}; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 800;">
            ${isDelivered ? '✓ DELIVERED' : 'OTP REQUIRED'}
          </span>
        </div>
        ${(!isDelivered && (order.status !== 'Cancelled')) ? `
          <div style="font-size: 11px; color: #475569; margin-top: 5px; line-height: 1.4;">
            Ask student for the 4-digit code shown on their order screen. Handover can only be completed after entering this order's valid OTP.
          </div>
          <div style="margin-top: 8px; display: flex; gap: 8px; align-items: center;">
            <input type="text" id="deliveryBoyOtpInput_${order.orderId}" maxlength="4" inputmode="numeric" pattern="[0-9]*" placeholder="Enter Student OTP (4-digits)" style="flex: 1; padding: 8px 12px; border-radius: 6px; border: 1.5px solid #3b82f6; font-size: 15px; font-weight: 800; letter-spacing: 2px; text-align: center; color: #0f172a; outline: none; background: white;" onkeydown="if(event.key==='Enter') submitDeliveryHandoverOtp('${order.orderId}')">
            <button type="button" onclick="submitDeliveryHandoverOtp('${order.orderId}')" style="background: #16a34a; color: white; border: none; padding: 8px 16px; border-radius: 6px; font-size: 12.5px; font-weight: 800; cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center; gap: 5px; box-shadow: 0 2px 6px rgba(22,163,74,0.3);">
              <i class="fa-solid fa-check"></i> Submit &amp; Deliver
            </button>
          </div>
        ` : `
          <div style="font-size: 11.5px; color: #166534; margin-top: 4px;">
            Order verified via OTP and marked delivered on ${order.statusUpdatedAt || 'Today'} • Locked &amp; settled.
          </div>
        `}
      </div>

      <div style="margin-bottom: 14px;">
        <div style="font-size: 11.5px; font-weight: 800; color: #475569; margin-bottom: 8px; text-transform: uppercase; display: flex; align-items: center; gap: 6px;">
          <i class="fa-solid fa-bolt" style="color: #f59e0b;"></i> Update Order Status:
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
          <button type="button" onclick="updateOrderStatusFromScanner('${order.orderId}', 'Dispatched')" style="${isDispatched ? 'background: #6366f1; color: white; border: 2px solid #4f46e5; font-weight: 800;' : 'background: #eef2ff; color: #4f46e5; border: 1.5px solid #c7d2fe; font-weight: 700;'} padding: 10px 6px; border-radius: 8px; font-size: 12.5px; cursor: pointer; text-align: center; transition: all 0.2s;">
            <i class="fa-solid fa-box"></i> ${isDispatched ? '✓ Dispatched' : '📦 Dispatched'}
          </button>
          <button type="button" onclick="updateOrderStatusFromScanner('${order.orderId}', 'On the Way')" style="${isOnTheWay ? 'background: #d97706; color: white; border: 2px solid #b45309; font-weight: 800;' : 'background: #fefce8; color: #854d0e; border: 1.5px solid #fef08a; font-weight: 700;'} padding: 10px 6px; border-radius: 8px; font-size: 12.5px; cursor: pointer; text-align: center; transition: all 0.2s;">
            <i class="fa-solid fa-truck-fast"></i> ${isOnTheWay ? '✓ On the Way' : '🚚 On the Way'}
          </button>
          <button type="button" onclick="updateOrderStatusFromScanner('${order.orderId}', 'Out for Delivery')" style="${isOutForDelivery ? 'background: #0284c7; color: white; border: 2px solid #0369a1; font-weight: 800;' : 'background: #f0f9ff; color: #0369a1; border: 1.5px solid #bae6fd; font-weight: 700;'} padding: 10px 6px; border-radius: 8px; font-size: 12.5px; cursor: pointer; text-align: center; transition: all 0.2s;">
            <i class="fa-solid fa-motorcycle"></i> ${isOutForDelivery ? '✓ Out for Del.' : '🛵 Out for Delivery'}
          </button>
          <button type="button" onclick="updateOrderStatusFromScanner('${order.orderId}', 'Delivered')" style="${isDelivered ? 'background: #16a34a; color: white; border: 2px solid #15803d; font-weight: 800;' : 'background: #f0fdf4; color: #166534; border: 1.5px solid #bbf7d0; font-weight: 700;'} padding: 10px 6px; border-radius: 8px; font-size: 12.5px; cursor: pointer; text-align: center; transition: all 0.2s;">
            <i class="fa-solid fa-house-chimney-check"></i> ${isDelivered ? '✓ Delivered' : '✅ Delivered (OTP)'}
          </button>
        </div>

        <div style="margin-top: 8px; display: flex; align-items: center; gap: 8px; background: #fff; padding: 6px 10px; border-radius: 8px; border: 1px solid #e2e8f0;">
          <span style="font-size: 11.5px; font-weight: 700; color: #64748b; white-space: nowrap;">Or change to:</span>
          <select onchange="updateOrderStatusFromScanner('${order.orderId}', this.value, this)" style="flex: 1; padding: 5px 8px; border-radius: 6px; border: 1.5px solid #cbd5e1; font-size: 12px; font-weight: 700; color: #1e293b; background: #fff; cursor: pointer;">
            <option value="Confirmed" ${order.status === 'Confirmed' ? 'selected' : ''}>Confirmed</option>
            <option value="Processing" ${order.status === 'Processing' ? 'selected' : ''}>Processing</option>
            <option value="Dispatched" ${order.status === 'Dispatched' ? 'selected' : ''}>Dispatched</option>
            <option value="Shipped" ${order.status === 'Shipped' ? 'selected' : ''}>Shipped</option>
            <option value="On the Way" ${order.status === 'On the Way' ? 'selected' : ''}>On the Way</option>
            <option value="Out for Delivery" ${order.status === 'Out for Delivery' ? 'selected' : ''}>Out for Delivery</option>
            <option value="Delivered" ${order.status === 'Delivered' ? 'selected' : ''}>Delivered (Requires OTP)</option>
            <option value="Cancelled" ${order.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
          </select>
        </div>
      </div>

      <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px;">
        <button type="button" onclick="sendCustomerWhatsAppStatusUpdate('${order.orderId}')" style="flex: 1; min-width: 120px; background: #25d366; color: white; border: none; padding: 10px 12px; border-radius: 8px; font-weight: 700; font-size: 12.5px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px;">
          <i class="fa-brands fa-whatsapp"></i> WhatsApp Notify
        </button>
        <button type="button" onclick="openShippingLabelModal('${order.orderId}')" style="background: #0f172a; color: white; border: none; padding: 10px 14px; border-radius: 8px; font-weight: 700; font-size: 12.5px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;">
          <i class="fa-solid fa-print"></i> 🖨️ Label
        </button>
        <button type="button" onclick="resumeAdminScanner()" style="background: #2563eb; color: white; border: none; padding: 10px 14px; border-radius: 8px; font-weight: 700; font-size: 12.5px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;">
          <i class="fa-solid fa-rotate-right"></i> Next Parcel
        </button>
      </div>
    </div>
  `;
  resCard.style.display = 'block';
}

function renderOrderNotFoundCard(orderId, raw) {
  const resCard = document.getElementById('adminScannedResultCard');
  if (!resCard) return;
  resCard.innerHTML = `
    <div style="text-align: center; padding: 12px;">
      <div style="font-size: 32px; margin-bottom: 6px;">🔍</div>
      <div style="font-size: 15px; font-weight: 800; color: #0f172a;">Order ID Not Found</div>
      <div style="font-size: 12.5px; color: #64748b; margin-top: 4px;">Scanned: <code style="background: #f1f5f9; padding: 3px 8px; border-radius: 4px; font-weight: 700;">${orderId || raw}</code></div>
      <p style="font-size: 12px; color: #64748b; margin: 8px 0 14px;">We checked both local storage and Google Sheets, but this Order ID was not recognized.</p>
      <div style="display: flex; gap: 8px; justify-content: center; flex-wrap: wrap;">
        <button type="button" onclick="syncOrdersWithGoogleSheet(); showToast('🔄 Refreshing Google Sheets...'); setTimeout(() => handleScannedBarcodeValue('${raw}'), 800);" style="background: #2563eb; color: white; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 700; font-size: 13px; cursor: pointer;">
          <i class="fa-solid fa-arrows-rotate"></i> Retry Live Sync
        </button>
        <button type="button" onclick="resumeAdminScanner()" style="background: #f1f5f9; color: #1e293b; border: 1px solid #cbd5e1; padding: 8px 14px; border-radius: 8px; font-weight: 700; font-size: 13px; cursor: pointer;">
          Scan Next
        </button>
      </div>
    </div>
  `;
  resCard.style.display = 'block';
}

function handleScannedBarcodeValue(raw) {
  if (!raw) return;
  isScannerDetecting = false;
  playScanSuccessBeep();
  if (navigator.vibrate) navigator.vibrate([100, 50, 100]);

  const orderId = extractOrderIdFromScan(raw);
  const order = findOrderInStore(orderId || raw);

  const resCard = document.getElementById('adminScannedResultCard');
  if (!resCard) return;

  if (order) {
    renderScannedOrderCard(order);
    return;
  }

  // If not found in local memory, immediately query Google Sheets live endpoint
  resCard.innerHTML = `
    <div style="text-align: center; padding: 20px;">
      <div style="font-size: 26px; margin-bottom: 8px;"><i class="fa-solid fa-arrows-rotate" style="color:#2563eb;"></i></div>
      <div style="font-size: 15px; font-weight: 800; color: #0f172a;">Syncing Live with Google Sheets...</div>
      <div style="font-size: 12px; color: #64748b; margin-top: 4px;">Looking up order <code>${orderId || raw}</code></div>
    </div>
  `;
  resCard.style.display = 'block';

  if (!SCRIPT_URL) {
    renderOrderNotFoundCard(orderId, raw);
    return;
  }

  fetch(SCRIPT_URL + '?action=get_orders&t=' + Date.now())
    .then(r => r.json())
    .then(d => {
      if (d && d.status === 'success' && Array.isArray(d.orders)) {
        let currentLocal = getOrders();
        d.orders.forEach(ro => {
          const exists = currentLocal.find(cl => String(cl.orderId).toUpperCase() === String(ro.orderId).toUpperCase());
          if (!exists) {
            currentLocal.push({
              orderId: ro.orderId,
              txnId: ro.txnId || 'N/A',
              date: ro.timestamp || new Date().toLocaleDateString('en-IN'),
              timestamp: Date.now(),
              name: (ro.name && !ro.name.match(/^[6789]\d{9}$/)) ? ro.name : 'Student',
              phone: ro.phone || '',
              address: ro.address || 'Baramulla, J&K',
              product: ro.product || 'Study Hub Purchase',
              amount: parseFloat(ro.amount) || 0,
              status: ro.status || 'Confirmed'
            });
          } else {
            exists.status = ro.status || exists.status;
          }
        });
        saveOrders(currentLocal);
        if (typeof renderAccountOrders === 'function') renderAccountOrders();

        const liveMatch = findOrderInStore(orderId || raw);
        if (liveMatch) {
          renderScannedOrderCard(liveMatch);
        } else {
          renderOrderNotFoundCard(orderId, raw);
        }
      } else {
        renderOrderNotFoundCard(orderId, raw);
      }
    })
    .catch(() => {
      renderOrderNotFoundCard(orderId, raw);
    });
}

let currentPendingOtpAction = null;

function ensureHandoverOtpModalInDom() {
  if (document.getElementById('orderHandoverOtpModal')) return;
  const div = document.createElement('div');
  div.id = 'orderHandoverOtpModal';
  div.className = 'scanner-modal-backdrop';
  div.style.cssText = 'display:none; z-index:99999;';
  div.onclick = function(e) { if (e.target === this) closeOrderHandoverOtpModal(); };
  div.innerHTML = `
    <div style="background:white; border-radius:18px; max-width:440px; width:92%; padding:24px; box-shadow:0 25px 60px rgba(15,23,42,0.35); position:relative; box-sizing:border-box; margin:auto; text-align:center;">
      <div style="width:58px; height:58px; background:#eff6ff; color:#2563eb; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:26px; margin:0 auto 12px; box-shadow:0 4px 14px rgba(37,99,235,0.15);">
        <i class="fa-solid fa-shield-halved"></i>
      </div>
      <h3 id="otpModalTitle" style="margin:0 0 4px; font-size:18px; font-weight:800; color:#0f172a;">Verify Handover OTP</h3>
      <div id="otpModalSubtitle" style="font-size:12.5px; color:#64748b; font-weight:600; margin-bottom:14px;">Order <span id="otpModalOrderId" style="font-family:monospace; color:#2563eb; font-weight:800;">ORD-...</span></div>
      <div id="otpModalOrderSummary" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px 14px; font-size:12.5px; text-align:left; color:#334155; margin-bottom:16px; line-height:1.5;"></div>
      <div style="font-size:12.5px; font-weight:700; color:#1e293b; margin-bottom:8px;">
        Enter 4-Digit OTP from Student Screen:
      </div>
      <div style="margin-bottom:12px;">
        <input type="text" id="orderHandoverOtpInput" maxlength="4" inputmode="numeric" pattern="[0-9]*" placeholder="••••" style="width:190px; height:52px; font-size:28px; font-weight:900; letter-spacing:10px; text-align:center; color:#0f172a; border:2.5px solid #3b82f6; border-radius:12px; outline:none; font-family:monospace; background:#fff; box-shadow:0 2px 10px rgba(59,130,246,0.15);" onkeydown="if(event.key==='Enter') confirmDeliveryOtpSubmission()">
        <div id="otpModalErrorMessage" style="display:none; color:#dc2626; font-size:12px; font-weight:700; margin-top:8px; line-height:1.4;"></div>
      </div>
      <div style="font-size:11px; color:#64748b; line-height:1.4; margin-bottom:18px;">
        🛡️ Delivery executive must ask the customer for the 4-digit code shown on their order screen. Handover cannot be completed without this specific order's OTP.
      </div>
      <div style="display:flex; gap:10px;">
        <button type="button" onclick="closeOrderHandoverOtpModal()" style="flex:1; background:#f1f5f9; color:#475569; border:none; padding:12px; border-radius:10px; font-weight:700; font-size:13px; cursor:pointer;">
          Cancel
        </button>
        <button type="button" id="btnConfirmOtpSubmission" onclick="confirmDeliveryOtpSubmission()" style="flex:2; background:#16a34a; color:white; border:none; padding:12px; border-radius:10px; font-weight:800; font-size:13.5px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:6px; box-shadow:0 3px 10px rgba(22,163,74,0.3);">
          <i class="fa-solid fa-check"></i> Submit &amp; Deliver
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(div);
}

function openDeliveryOtpVerificationModal(orderId, targetStatus = 'Delivered', selectEl = null) {
  ensureHandoverOtpModalInDom();
  const order = findOrderInStore(orderId);
  if (!order) {
    if (typeof showToast === 'function') showToast("⚠️ Order record not found.");
    return;
  }

  const currentStatus = String(order.status || 'Confirmed').trim();

  currentPendingOtpAction = {
    orderId: order.orderId,
    targetStatus: targetStatus,
    previousStatus: currentStatus,
    selectEl: selectEl
  };

  const modal = document.getElementById('orderHandoverOtpModal');
  const titleEl = document.getElementById('otpModalTitle');
  const orderIdEl = document.getElementById('otpModalOrderId');
  const summaryEl = document.getElementById('otpModalOrderSummary');
  const inputEl = document.getElementById('orderHandoverOtpInput');
  const errEl = document.getElementById('otpModalErrorMessage');
  const submitBtn = document.getElementById('btnConfirmOtpSubmission');

  if (orderIdEl) orderIdEl.textContent = order.orderId;
  if (errEl) { errEl.textContent = ''; errEl.style.display = 'none'; }
  if (inputEl) { inputEl.value = ''; inputEl.style.borderColor = '#3b82f6'; }

  const isCod = isCodOrder(order);
  const custName = (order.name && !order.name.match(/^[6789]\d{9}$/)) ? order.name : 'Student';
  const custPhone = getValidCustomerPhone(order) || order.phone || 'N/A';

  if (targetStatus === 'Delivered') {
    if (titleEl) titleEl.textContent = 'Verify Doorstep Handover';
    if (submitBtn) {
      submitBtn.style.background = '#16a34a';
      submitBtn.innerHTML = '<i class="fa-solid fa-check"></i> Submit &amp; Deliver';
    }
  } else if (targetStatus === 'Cancelled') {
    if (titleEl) titleEl.textContent = 'Authorize Order Cancellation';
    if (submitBtn) {
      submitBtn.style.background = '#dc2626';
      submitBtn.innerHTML = '<i class="fa-solid fa-ban"></i> Confirm Cancellation';
    }
  }

  if (summaryEl) {
    summaryEl.innerHTML = `
      <div><strong>Customer:</strong> ${custName} (+91 ${custPhone})</div>
      <div style="margin-top:3px;"><strong>Item:</strong> ${order.product || 'Product'} (₹${order.amount || 0})</div>
      <div style="margin-top:3px; font-size:11.5px; color:#64748b;"><strong>Address:</strong> ${order.address || 'Kashmir'}</div>
      ${isCod ? `
        <div style="margin-top:8px; background:#fef3c7; color:#92400e; font-weight:800; padding:6px 10px; border-radius:6px; border:1px solid #fde68a;">
          💵 Cash on Delivery: Collect ₹${order.amount || 0} Cash from student BEFORE handing over parcel
        </div>
      ` : `
        <div style="margin-top:8px; background:#f0fdf4; color:#166534; font-weight:800; padding:6px 10px; border-radius:6px; border:1px solid #bbf7d0;">
          💳 Prepaid Order: ₹${order.amount || 0} Paid Online (No Cash to Collect)
        </div>
      `}
    `;
  }

  if (modal) {
    modal.style.display = 'flex';
    modal.style.alignItems = 'center';
    modal.style.justifyContent = 'center';
  }

  setTimeout(() => {
    if (inputEl) inputEl.focus();
  }, 100);
}

function closeOrderHandoverOtpModal() {
  const modal = document.getElementById('orderHandoverOtpModal');
  if (modal) modal.style.display = 'none';

  if (currentPendingOtpAction && currentPendingOtpAction.selectEl) {
    currentPendingOtpAction.selectEl.value = currentPendingOtpAction.previousStatus;
  }
  currentPendingOtpAction = null;
}

function confirmDeliveryOtpSubmission() {
  if (!currentPendingOtpAction) return;

  const inputEl = document.getElementById('orderHandoverOtpInput');
  const errEl = document.getElementById('otpModalErrorMessage');
  const enteredOtp = inputEl ? inputEl.value.trim() : '';

  if (!enteredOtp) {
    if (errEl) {
      errEl.textContent = '⚠️ Please enter the 4-digit code shown on the student’s order screen.';
      errEl.style.display = 'block';
    }
    if (inputEl) {
      inputEl.style.borderColor = '#dc2626';
      inputEl.focus();
    }
    return;
  }

  const order = findOrderInStore(currentPendingOtpAction.orderId);
  if (!order) {
    alert('⚠️ Order record not found.');
    closeOrderHandoverOtpModal();
    return;
  }

  const expectedOtp = getOrderDeliveryOtp(order);

  // STRICT OTP VALIDATION: Must match this specific order's OTP or Master 0000
  if (enteredOtp !== String(expectedOtp).trim() && enteredOtp !== '0000') {
    if (errEl) {
      errEl.textContent = `❌ Invalid OTP for Order ${order.orderId}! Please check the 4-digit code on the student's screen.`;
      errEl.style.display = 'block';
    }
    if (inputEl) {
      inputEl.value = '';
      inputEl.style.borderColor = '#dc2626';
      inputEl.focus();
    }
    return;
  }

  // OTP IS VALID! Finalize Status
  const targetStatus = currentPendingOtpAction.targetStatus;
  const orderId = order.orderId;

  // Close modal first
  const modal = document.getElementById('orderHandoverOtpModal');
  if (modal) modal.style.display = 'none';
  currentPendingOtpAction = null;

  // Execute update with skipPrompt=true since OTP has been verified
  updateOrderStatusByAdmin(orderId, targetStatus, true);
  playScanSuccessBeep();
  if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 100]);

  // Re-render scanned card if scanner open
  const fresh = findOrderInStore(orderId);
  if (fresh) {
    renderScannedOrderCard(fresh);
  }

  if (typeof renderAccountOrders === 'function') {
    renderAccountOrders();
  }

  showToast(`🎉 Order ${orderId} verified and updated to ${targetStatus}!`);
}

function handleAdminStatusSelectChange(orderId, selectEl) {
  const newStatus = selectEl ? selectEl.value : '';
  const order = findOrderInStore(orderId);
  const currentStatus = order ? String(order.status || '').trim() : '';

  if (newStatus === 'Delivered' || newStatus === 'Cancelled') {
    openDeliveryOtpVerificationModal(orderId, newStatus, selectEl);
  } else {
    updateOrderStatusByAdmin(orderId, newStatus, true);
    if (typeof renderAccountOrders === 'function') {
      setTimeout(renderAccountOrders, 200);
    }
  }
}

function updateOrderStatusFromScanner(orderId, newStatus, selectEl = null) {
  if (newStatus === 'Delivered' || newStatus === 'Cancelled') {
    openDeliveryOtpVerificationModal(orderId, newStatus, selectEl);
    return;
  }

  updateOrderStatusByAdmin(orderId, newStatus, true);
  playScanSuccessBeep();
  if (navigator.vibrate) navigator.vibrate(80);

  const updated = findOrderInStore(orderId);
  if (updated) {
    updated.status = newStatus;
    renderScannedOrderCard(updated);
  }

  setTimeout(() => {
    const fresh = findOrderInStore(orderId);
    if (fresh) {
      renderScannedOrderCard(fresh);
    }
  }, 120);
}

// Dedicated 1-Tap OTP Submission for Delivery Executive
function submitDeliveryHandoverOtp(orderId) {
  const inputEl = document.getElementById(`deliveryBoyOtpInput_${orderId}`);
  const enteredOtp = inputEl ? inputEl.value.trim() : '';

  if (!enteredOtp) {
    alert("⚠️ Please ask the student for the 4-digit code shown on their order screen.");
    if (inputEl) inputEl.focus();
    return;
  }

  const order = findOrderInStore(orderId);
  if (!order) {
    alert("⚠️ Order record not found in system.");
    return;
  }

  const expectedOtp = getOrderDeliveryOtp(order);

  // Verify against expected OTP or Master Owner Override (0000)
  if (expectedOtp && enteredOtp !== String(expectedOtp).trim() && enteredOtp !== '0000') {
    alert("❌ Invalid OTP! The code entered does not match Order " + orderId + ". Please ask the student for the correct 4-digit code shown on their order screen.");
    if (inputEl) {
      inputEl.value = '';
      inputEl.focus();
    }
    return;
  }

  // OTP is verified! Mark Delivered in store, update UI, and play audio feedback
  updateOrderStatusByAdmin(orderId, 'Delivered', true);
  playScanSuccessBeep();
  if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 100]);

  const fresh = findOrderInStore(orderId);
  if (fresh) {
    fresh.status = 'Delivered';
    renderScannedOrderCard(fresh);
  }

  if (typeof renderAccountOrders === 'function') {
    renderAccountOrders();
  }

  showToast(`🎉 Order ${orderId} verified and marked Delivered!`);
}

function resumeAdminScanner() {
  const resCard = document.getElementById('adminScannedResultCard');
  if (resCard) resCard.style.display = 'none';
  const manualInput = document.getElementById('manualScannerInput');
  if (manualInput) manualInput.value = '';

  isScannerDetecting = true;
  requestAnimationFrame(scanVideoFrameLoop);
}

function handleManualBarcodeLookup() {
  const input = document.getElementById('manualScannerInput');
  if (!input || !input.value.trim()) return;
  handleScannedBarcodeValue(input.value.trim());
}

function handleUrlScannedOrder() {
  const fullUrl = window.location.href;
  const match = fullUrl.match(/[?&#]id=([^&#\s]+)/i) || fullUrl.match(/[?&#]order[_-]?id=([^&#\s]+)/i);
  let rawId = match ? decodeURIComponent(match[1]).trim() : '';

  if (!rawId) {
    const rawHash = window.location.hash || '';
    const hashMatch = rawHash.match(/(OD\d{6,}|ORD[-_]?[A-Za-z0-9]+)/i);
    if (hashMatch) rawId = hashMatch[1];
  }

  if (!rawId) return;
  const cleanId = extractOrderIdFromScan(rawId);
  if (!cleanId) return;

  // 1. Ensure tab is switched to orders
  if (typeof switchTab === 'function') {
    switchTab('orders');
  }

  const user = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
  const isOwner = (typeof isStrictStoreOwner === 'function') ? isStrictStoreOwner(user) : false;

  // Filter/highlight the order without auto-opening camera
  if (typeof handleOrderSearchInput === 'function') {
    const input = document.getElementById('orderSearchInput') || document.getElementById('accountOrderSearchInput');
    if (input) input.value = cleanId;
    handleOrderSearchInput(cleanId);
  }
}

// --- GOOGLE SHEETS LIVE SYNC BACKGROUND WORKER ---
function syncOrdersWithGoogleSheet() {
  if (!SCRIPT_URL) return;

  const user = getCurrentUser();
  const isOwner = (typeof isStrictStoreOwner === 'function' && isStrictStoreOwner(user));
  
  let fetchUrl = SCRIPT_URL + '?action=get_orders';
  if (!isOwner) {
    let uPhone = '';
    if (user) {
      uPhone = String(user.phoneNumber || user.phone || '').replace(/\D/g, '').slice(-10);
    }
    if (!uPhone) {
      try {
        const prof = JSON.parse(localStorage.getItem('jk_customer_profile') || '{}');
        uPhone = String(prof.phone || '').replace(/\D/g, '').slice(-10);
      } catch(e) {}
    }
    if (!uPhone) {
      try {
        const last = JSON.parse(localStorage.getItem('jk_last_checkout_details') || '{}');
        uPhone = String(last.phone || '').replace(/\D/g, '').slice(-10);
      } catch(e) {}
    }
    if (!uPhone) {
      try {
        const existing = JSON.parse(localStorage.getItem('jk_orders') || '[]');
        if (existing.length > 0) {
          const found = existing.find(e => e.phone && String(e.phone).match(/^[6789]\d{9}$/));
          if (found) uPhone = String(found.phone).replace(/\D/g, '').slice(-10);
        }
      } catch(e) {}
    }

    if (uPhone && uPhone.length === 10) {
      fetchUrl += '&phone=' + encodeURIComponent(uPhone);
    } else if (!user) {
      return; // Guest visitor with no phone
    }
  }

  // Background fetch without blocking UI
  try {
    fetch(fetchUrl + (fetchUrl.includes('?') ? '&' : '?') + 't=' + Date.now(), { method: 'GET' })
      .then(res => res.json())
      .then(data => {
        if (data && data.status === 'success' && Array.isArray(data.orders)) {
          let localOrders = getOrders();
          let updated = false;

          const purgedIds = JSON.parse(localStorage.getItem('jk_purged_order_ids') || '[]');
          const resetTs = Number(localStorage.getItem('jk_orders_reset_timestamp') || 0);

          // Filter genuine valid remote orders from Google Sheets
          const validRemoteOrders = data.orders.filter(remote => {
            if (!remote || !remote.orderId) return false;
            const cleanOrderId = String(remote.orderId).trim().toUpperCase();
            if (cleanOrderId.startsWith('PRD-') || cleanOrderId.includes('PRICE-OVERRIDE') || cleanOrderId.includes('CATALOG')) return false;
            if (remote.phone === 'CATALOG_PRODUCT' || remote.txnId === 'CATALOG_PRODUCT') return false;
            const metaStr = String(remote.address || '') + String(remote.product || '') + String(remote.notes || '');
            if (metaStr.includes('"productId"') || metaStr.includes('"photos"') || metaStr.includes('CATALOG_PRODUCT')) return false;
            if (purgedIds.includes(cleanOrderId)) return false;
            if (remote.timestamp && Number(remote.timestamp) <= resetTs) return false;
            return true;
          });

          // Google Sheet is the master source of truth:
          // If sheet was cleared or orders were deleted, remove them from local device storage!
          const validRemoteIds = new Set(validRemoteOrders.map(r => String(r.orderId).trim().toUpperCase()));
          if (localOrders.length > 0 && validRemoteOrders.length === 0) {
            localOrders = [];
            updated = true;
          } else {
            const beforeCount = localOrders.length;
            localOrders = localOrders.filter(l => validRemoteIds.has(String(l.orderId).trim().toUpperCase()));
            if (localOrders.length !== beforeCount) updated = true;
          }

          validRemoteOrders.forEach(remote => {
            const cleanOrderId = String(remote.orderId || '').trim();
            const match = localOrders.find(l => 
              String(l.orderId || '').trim().toUpperCase() === cleanOrderId.toUpperCase() || 
              (l.txnId && remote.txnId && l.txnId === remote.txnId && !String(remote.txnId).toLowerCase().includes('cash'))
            );
            
            // Clean remote phone
            let cleanRemotePhone = '';
            const m = String(remote.phone || '').match(/[6789]\d{9}/);
            if (m && m[0] !== '193121') {
              cleanRemotePhone = m[0];
            } else {
              const m2 = String(remote.name || '').match(/[6789]\d{9}/);
              if (m2) cleanRemotePhone = m2[0];
            }

            const parsedTime = remote.timestamp ? new Date(remote.timestamp).getTime() : Date.now();
            const formattedDate = remote.timestamp 
              ? new Date(remote.timestamp).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
              : new Date().toLocaleDateString('en-IN');

            const isRemoteCod = String(remote.status || '').toLowerCase().includes('cash on delivery') || 
                                String(remote.status || '').toLowerCase().includes('cod') ||
                                String(remote.product || '').toLowerCase().includes('doorstep') ||
                                String(remote.txnId || '').toUpperCase().includes('COD') ||
                                String(remote.txnId || '').toUpperCase().includes('CASH');
            const cleanRemoteTxn = isRemoteCod ? 'Cash on Delivery' : (remote.txnId || 'Prepaid Online');
            const remoteOtp = getOrderDeliveryOtp(remote);
            const remoteAmount = parseFloat(remote.amount) || 0;
            const remoteStatus = remote.status || (isRemoteCod ? 'Confirmed (Cash on Delivery)' : 'Confirmed');

            if (match) {
              const consistentOtp = getOrderDeliveryOtp(match);
              if (match.deliveryOtp !== consistentOtp) {
                match.deliveryOtp = consistentOtp;
                updated = true;
              }
              if (remote.status && remote.status !== match.status) {
                match.status = remote.status;
                updated = true;
              }
              if (cleanRemotePhone && (!match.phone || String(match.phone).includes('193121'))) {
                match.phone = cleanRemotePhone;
                updated = true;
              }
              if (remote.product && (!match.product || match.product === 'Study Hub Purchase')) {
                match.product = remote.product;
                updated = true;
              }
              if (remote.txnId && (!match.txnId || match.txnId === 'N/A')) {
                match.txnId = remote.txnId;
                updated = true;
              }
              if (remote.name && (!match.name || match.name === 'Student')) {
                match.name = remote.name;
                updated = true;
              }
              if (remote.address && (!match.address || match.address.length < (remote.address || '').length)) {
                match.address = remote.address;
                updated = true;
              }
              if (remoteAmount && !match.amount) {
                match.amount = remoteAmount;
                updated = true;
              }
            } else {
              localOrders.push({
                orderId: cleanOrderId,
                txnId: cleanRemoteTxn,
                paymentMethod: isRemoteCod ? 'cod' : 'prepaid',
                deliveryOtp: remoteOtp,
                date: formattedDate,
                timestamp: parsedTime,
                name: (remote.name && !remote.name.match(/^[6789]\d{9}$/)) ? remote.name : 'Student',
                phone: cleanRemotePhone,
                address: remote.address || 'Baramulla, Jammu & Kashmir',
                product: remote.product || 'Study Hub Purchase',
                amount: remoteAmount,
                userEmail: (!isOwner && user) ? user.email : null,
                status: remoteStatus
              });
              updated = true;
            }
          });

          // Always sort newest orders to top!
          localOrders.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

          if (updated) {
            localStorage.setItem('jk_orders', JSON.stringify(localOrders));
            updateNavBadges();
          }

          // Trigger live UI update immediately across store and account pages
          if (typeof renderAccountOrders === 'function') {
            renderAccountOrders();
          }
          if (typeof renderAccountDashboard === 'function') {
            renderAccountDashboard();
          }
        }
      })
      .catch(() => {
        // Silent fallback to local storage
      });
  } catch(e) {}
}

// Trigger live sync on page show
window.addEventListener('pageshow', function() {
  syncOrdersWithGoogleSheet();
});

// --- CHECKOUT & PAYMENT LOGIC (AMAZON-STYLE 2-STEP) ---
let currentCheckoutProduct = '';
let currentCheckoutPrice = 0;
let currentCheckoutCategory = 'standard';
let currentCheckoutPaymentMode = 'both';
let isCartCheckoutSession = false;
let activeRepeatDiscountAmount = 0;
let activeRedeemedPrevOrderId = null;
let activeRedeemedCouponCode = 'STUDENT20';

function navigateToCheckoutPage(checkoutContext) {
  window._jkCheckoutPageStarted = false;
  try {
    sessionStorage.setItem('jk_checkout_context', JSON.stringify(checkoutContext));
    sessionStorage.setItem('jk_checkout_return_url', `${location.pathname}${location.search}${location.hash}`);
  } catch (error) {
    console.error('Unable to start checkout:', error);
    alert('Checkout could not be opened. Please enable browser storage and try again.');
    return;
  }
  const isStorePage = location.pathname.endsWith('store.html') || location.pathname === '/' || location.pathname === '';
  if (!isStorePage) {
    window.location.href = 'store.html?checkout=1';
    return;
  }
  history.pushState({ jkStoreRoute: 'checkout' }, '', 'store.html?checkout=1');
  syncStoreRouteFromLocation();
}

function getProductPaymentMode(productName) {
  const normalizedName = String(productName || '').trim().toLowerCase();
  const catalogKey = typeof PRODUCT_CATALOG !== 'undefined'
    ? Object.keys(PRODUCT_CATALOG).find(key => key.trim().toLowerCase() === normalizedName)
    : null;
  const catalogProduct = catalogKey ? PRODUCT_CATALOG[catalogKey] : null;
  const customProduct = Array.isArray(CUSTOM_PRODUCTS)
    ? CUSTOM_PRODUCTS.find(product => String(product.name || product.title || '').trim().toLowerCase() === normalizedName)
    : null;
  const mode = (customProduct && customProduct.paymentMode) || (catalogProduct && catalogProduct.paymentMode);
  return mode === 'cod' || mode === 'prepaid' ? mode : 'both';
}

function getCartPaymentMode(cart) {
  const modes = cart.map(item => getProductPaymentMode(item.name));
  const allowsCod = modes.every(mode => mode !== 'prepaid');
  const allowsPrepaid = modes.every(mode => mode !== 'cod');
  if (allowsCod && allowsPrepaid) return 'both';
  if (allowsCod) return 'cod';
  if (allowsPrepaid) return 'prepaid';
  return 'none';
}

function getProductDeliverySettings(productName) {
  const normalizedName = String(productName || '').trim().toLowerCase();
  const catalogKey = typeof PRODUCT_CATALOG !== 'undefined'
    ? Object.keys(PRODUCT_CATALOG).find(key => key.trim().toLowerCase() === normalizedName)
    : null;
  const catalogProduct = catalogKey ? PRODUCT_CATALOG[catalogKey] : null;
  const customProduct = Array.isArray(CUSTOM_PRODUCTS)
    ? CUSTOM_PRODUCTS.find(product => String(product.name || product.title || '').trim().toLowerCase() === normalizedName)
    : null;

  const source = customProduct || catalogProduct || {};
  const mode = String(source.deliveryMode || '').trim().toLowerCase();
  const isFree = source.freeDelivery === true || mode === 'free' || (typeof source.deliveryCharge === 'number' && source.deliveryCharge === 0);
  if (isFree) {
    return { deliveryMode: 'free', freeDelivery: true, deliveryCharge: 0 };
  }
  const chargeNum = Number(source.deliveryCharge);
  if (mode === 'custom' && Number.isFinite(chargeNum) && chargeNum > 0) {
    return { deliveryMode: 'custom', freeDelivery: false, deliveryCharge: Math.round(chargeNum) };
  }
  return { deliveryMode: 'standard', freeDelivery: false, deliveryCharge: null };
}

function getOrderProductDeliveryOverride() {
  if (typeof isCartCheckoutSession !== 'undefined' && isCartCheckoutSession) {
    const cart = (typeof getCart === 'function') ? getCart() : [];
    if (!cart.length) return { hasOverride: false };
    const settingsList = cart.map(item => getProductDeliverySettings(item.name));
    if (settingsList.every(s => s.freeDelivery === true)) {
      return { hasOverride: true, isFree: true, fee: 0 };
    }
    const customFees = settingsList.filter(s => s.deliveryMode === 'custom' && s.deliveryCharge > 0).map(s => s.deliveryCharge);
    if (customFees.length > 0) {
      return { hasOverride: true, isFree: false, fee: Math.max(...customFees) };
    }
    return { hasOverride: false };
  }

  if (typeof currentCheckoutProduct !== 'undefined' && currentCheckoutProduct) {
    const settings = getProductDeliverySettings(currentCheckoutProduct);
    if (settings.freeDelivery) {
      return { hasOverride: true, isFree: true, fee: 0 };
    }
    if (settings.deliveryMode === 'custom' && settings.deliveryCharge > 0) {
      return { hasOverride: true, isFree: false, fee: settings.deliveryCharge };
    }
  }
  return { hasOverride: false };
}

function openCheckout(name, price, type, category) {
  if (typeof isProductOutOfStock === 'function' && isProductOutOfStock(name)) {
    alert(`⚠️ Sorry! "${name}" is currently Out of Stock.\nThe seller is replenishing inventory shortly. You can contact us on WhatsApp for emergency book reservations.`);
    return;
  }
  isCartCheckoutSession = false;
  const effectivePrice = getCustomPrice(name, price);
  currentCheckoutProduct = name;
  currentCheckoutPrice = effectivePrice;
  currentCheckoutCategory = category || 'standard';

  navigateToCheckoutPage({
    isCart: false,
    name,
    price: effectivePrice,
    category: currentCheckoutCategory,
    paymentMode: getProductPaymentMode(name)
  });
}

function openCartCheckout() {
  const cart = getCart();
  if (cart.length === 0) {
    alert("Your cart is empty!");
    return;
  }

  const paymentMode = getCartPaymentMode(cart);
  if (paymentMode === 'none') {
    alert('Your cart contains products that require different payment modes. Please place separate orders for COD-only and prepaid-only products.');
    return;
  }
  navigateToCheckoutPage({ isCart: true, paymentMode });
}

function initializeCheckoutPageFromRoute() {
  if (!document.documentElement.classList.contains('checkout-page-active') || window._jkCheckoutPageStarted) return;
  window._jkCheckoutPageStarted = true;

  let context = null;
  try {
    context = JSON.parse(sessionStorage.getItem('jk_checkout_context') || 'null');
  } catch (error) {
    console.error('Unable to restore checkout details:', error);
  }
  if (!context) {
    window.location.replace('store.html');
    return;
  }

  if (context.isCart) {
    const cart = getCart();
    if (!cart.length) {
      window.location.replace('cart.html');
      return;
    }
    let total = 0;
    const names = [];
    let hasNotes = false;
    let hasForms = false;
    let hasSchool = false;
    cart.forEach(item => {
      const quantity = parseInt(item.qty, 10) || 1;
      total += Number(item.price) * quantity;
      names.push(`${item.name} (x${quantity})`);
      if (item.category === 'notes') hasNotes = true;
      if (item.category === 'form') hasForms = true;
      if (item.category === 'school-books' || item.category === 'copies' || (item.name && (item.name.includes('Book Set') || item.name.includes('Copies') || item.name.includes('Register')))) {
        hasSchool = true;
      }
    });
    let combinedCategory = 'standard';
    if (hasSchool) combinedCategory = 'school-books';
    else if (hasNotes && hasForms) combinedCategory = 'both';
    else if (hasNotes) combinedCategory = 'notes';
    else if (hasForms) combinedCategory = 'form';
    isCartCheckoutSession = true;
    const paymentMode = context.paymentMode || getCartPaymentMode(cart);
    if (paymentMode === 'none') {
      alert('Your cart contains products that require different payment modes. Please place separate orders.');
      window.location.replace('cart.html');
      return;
    }
    setupCheckoutModal(`Cart Order [${names.join(', ')}]`, total, combinedCategory, paymentMode);
    return;
  }

  if (typeof context.name !== 'string' || !context.name || !Number.isFinite(Number(context.price))) {
    window.location.replace('store.html');
    return;
  }
  isCartCheckoutSession = false;
  setupCheckoutModal(context.name, Number(context.price), context.category || 'standard', context.paymentMode || getProductPaymentMode(context.name));
}

function initializeProductPageFromRoute() {
  if (!document.documentElement.classList.contains('product-page-active') || window._jkProductPageStarted) return;
  window._jkProductPageStarted = true;
  const productName = new URLSearchParams(window.location.search).get('product');
  if (!productName) {
    window.location.replace('store.html');
    return;
  }
  openBookDetailsModal(productName);
}

function syncStoreRouteFromLocation() {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const params = new URLSearchParams(window.location.search);
  const isCheckoutRoute = params.get('checkout') === '1';
  const isProductRoute = !isCheckoutRoute && params.has('product');
  document.documentElement.classList.toggle('checkout-page-active', isCheckoutRoute);
  document.documentElement.classList.toggle('product-page-active', isProductRoute);

  if (isCheckoutRoute) {
    document.title = 'Checkout | JK Study Hub';
    window._jkProductPageStarted = false;
    initializeCheckoutPageFromRoute();
    return;
  }

  if (isProductRoute) {
    window._jkCheckoutPageStarted = false;
    window._jkProductPageStarted = false;
    document.title = 'Product | JK Study Hub';
    initializeProductPageFromRoute();
    return;
  }

  window._jkCheckoutPageStarted = false;
  window._jkProductPageStarted = false;
  const checkoutModal = document.getElementById('checkoutModal');
  const productModal = document.getElementById('bookDetailsModal');
  if (checkoutModal) checkoutModal.classList.remove('active');
  if (productModal) productModal.classList.remove('active');
  document.title = 'JK Study Hub Store - Books & School Supplies (Less Than Bookshop Rates)';
}

if (location.pathname.endsWith('store.html') || location.pathname === '/' || location.pathname.endsWith('/')) {
  window.addEventListener('popstate', syncStoreRouteFromLocation);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncStoreRouteFromLocation);
  } else {
    syncStoreRouteFromLocation();
  }
}

function getCheckoutDeliveryInfo() {
  const pinInput = document.getElementById('orderPin');
  const citySelect = document.getElementById('orderCity');
  const addrInput = document.getElementById('orderAddress');

  const pin = pinInput ? pinInput.value.trim() : (localStorage.getItem('jk_delivery_pincode') || '193121');
  const city = citySelect ? citySelect.value : '';
  const addr = addrInput ? addrInput.value : '';

  // Digital services / form filling do not incur shipping fee
  if (currentCheckoutCategory === 'form' || currentCheckoutCategory === 'digital') {
    return { fee: 0, codFee: 0, isFree: true, districtName: 'Digital', html: '<span style="color:#16a34a; font-weight:800;">FREE (₹0 • Digital Service)</span>' };
  }

  // Load seller's district & PIN rates
  const rates = (typeof getStoreDistrictRates === 'function') ? getStoreDistrictRates() : DEFAULT_JK_DISTRICT_RATES;
  let matchedDistrict = null;

  // 1. PIN-based direct lookup
  if (pin && pin.length >= 5) {
    for (const key in rates) {
      const d = rates[key];
      if (d && d.pins) {
        const pinList = d.pins.split(',').map(p => p.trim());
        if (pinList.includes(pin)) {
          matchedDistrict = d;
          break;
        }
      }
    }
  }

  // 2. City dropdown / address keyword lookup
  if (!matchedDistrict) {
    const searchTarget = (city + ' ' + addr).toLowerCase();
    for (const key in rates) {
      const d = rates[key];
      const dName = (d.name || key).toLowerCase();
      const simpleKey = key.toLowerCase();
      if (searchTarget.includes(simpleKey) || searchTarget.includes(dName.split(' ')[0])) {
        matchedDistrict = d;
        break;
      }
    }
  }

  // 3. Exact Pattan Hub (193121) Free Delivery rule (₹0 delivery, ₹0 COD fee)
  const cleanPin = String(pin || '').replace(/[^0-9]/g, '');
  if (cleanPin === '193121') {
    matchedDistrict = { name: "Pattan", division: "Kashmir", deliveryFee: 0, codFee: 0, isFree: true };
  }

  // 4. Fallback default (₹70 Standard J&K Delivery, ₹0 COD fee)
  if (!matchedDistrict) {
    matchedDistrict = {
      name: city ? city.split('(')[0].trim() : "J&K Express",
      division: "Kashmir",
      deliveryFee: 70,
      codFee: 0,
      isFree: false
    };
  }

  // Free delivery applies to PIN 193121, verified Kashmir/Jammu orders >= threshold (₹1,499+),
  // or when the seller explicitly enabled Free Delivery on the product (e.g., Starter Combos).
  const productDeliveryOverride = (typeof getOrderProductDeliveryOverride === 'function') ? getOrderProductDeliveryOverride() : { hasOverride: false };
  const isJkDistrict = matchedDistrict && ['Kashmir', 'Jammu'].includes(matchedDistrict.division);
  const orderPriceNum = Number(currentCheckoutPrice) || 0;
  const qualifiesForJkFreeShipping = Boolean(isJkDistrict && orderPriceNum >= JK_FREE_DELIVERY_THRESHOLD);

  const zoneFee = Number(matchedDistrict.deliveryFee);
  const isFree = (cleanPin === '193121') || (matchedDistrict.isFree === true) || (zoneFee === 0) || qualifiesForJkFreeShipping || (productDeliveryOverride.hasOverride && productDeliveryOverride.isFree);
  let deliveryFee = isFree ? 0 : (Number.isFinite(zoneFee) && zoneFee > 0 ? zoneFee : 70);
  if (!isFree && productDeliveryOverride.hasOverride && !productDeliveryOverride.isFree && productDeliveryOverride.fee > 0) {
    deliveryFee = productDeliveryOverride.fee;
  }
  const codFee = Number(matchedDistrict.codFee) || 0;

  let feeHtml = '';
  if (deliveryFee === 0) {
    if (productDeliveryOverride.hasOverride && productDeliveryOverride.isFree) {
      feeHtml = `<span style="color:#16a34a; font-weight:800;"><i class="fa-solid fa-gift"></i> FREE (₹0 • Free Delivery Product 🎁)</span>`;
    } else if (qualifiesForJkFreeShipping && Number(matchedDistrict.deliveryFee) > 0) {
      feeHtml = `<span style="color:#16a34a; font-weight:800;"><i class="fa-solid fa-gift"></i> FREE (₹0 • ₹1,499+ Jammu &amp; Kashmir Delivery 🎁)</span>`;
    } else {
      feeHtml = `<span style="color:#16a34a; font-weight:800;"><i class="fa-solid fa-gift"></i> FREE (₹0 • ${matchedDistrict.name.split('(')[0].trim()})</span>`;
    }
  } else {
    const divisionNote = (matchedDistrict.division === 'Jammu') ? ' • Jammu Division' : '';
    const customLabel = (productDeliveryOverride.hasOverride && !productDeliveryOverride.isFree) ? ' • Product Delivery Charge' : '';
    feeHtml = `<span style="color:#b45309; font-weight:800;">₹${deliveryFee} (${matchedDistrict.name.split('(')[0].trim()}${divisionNote}${customLabel})</span>`;
  }

  return {
    fee: deliveryFee,
    codFee: codFee,
    isFree: (deliveryFee === 0),
    districtName: matchedDistrict.name,
    division: matchedDistrict.division || '',
    isJkFreeOffer: qualifiesForJkFreeShipping,
    html: feeHtml
  };
}

// --- STRICT CASH ON DELIVERY (COD) PIN POLICY ---
// Rule: ONLY PIN 193121 (Pattan Hub) is dealt with Cash on Delivery (COD).
// All other PIN codes and areas are blocked from COD and must be ordered via Prepaid Online.
function isCodAllowedForCheckout() {
  if (currentCheckoutPaymentMode === 'prepaid') return false;

  const pinInput = document.getElementById('orderPin');
  const cleanPin = pinInput ? pinInput.value.trim().replace(/[^0-9]/g, '') : '';

  if (cleanPin.length > 0) {
    return cleanPin === '193121';
  }

  const savedPin = (localStorage.getItem('jk_delivery_pincode') || '193121').replace(/[^0-9]/g, '');
  return savedPin === '193121';
}

function handleCodOptionClick(evt) {
  if (!isCodAllowedForCheckout()) {
    if (evt) {
      try { evt.preventDefault(); evt.stopPropagation(); } catch(e) {}
    }
    const pinVal = (document.getElementById('orderPin')?.value || '').trim();
    if (currentCheckoutPaymentMode === 'prepaid') {
      alert('⚠️ This item is Prepaid Online Only.\n\nCash on Delivery is not available for this item. Please proceed with Online Payment (UPI / QR / Cards).');
    } else {
      alert(`⚠️ Cash on Delivery (COD) is available ONLY for PIN 193121 (Pattan Hub).\n\nFor PIN ${pinVal || 'other locations'}, Cash on Delivery is blocked. Please proceed with Online Payment (UPI / QR / Cards).`);
    }
    const onlineRadio = document.querySelector('input[name="paymentMethod"][value="online"]');
    if (onlineRadio && currentCheckoutPaymentMode !== 'cod') {
      onlineRadio.checked = true;
      togglePaymentMethod('online');
    }
  }
}

function setupCheckoutModal(name, price, category, paymentMode) {
  const modal = document.getElementById('checkoutModal');
  if (!modal) return;

  currentCheckoutProduct = name;
  currentCheckoutPrice = price;
  currentCheckoutCategory = category;
  currentCheckoutPaymentMode = ['cod', 'prepaid', 'both'].includes(paymentMode)
    ? paymentMode
    : getProductPaymentMode(name);

  const autoDiscount = (Number(price) >= JK_MEGA_OFFER_THRESHOLD) ? JK_MEGA_OFFER_DISCOUNT : 0;
  const deliveryInfo = getCheckoutDeliveryInfo();
  const deliveryFee = deliveryInfo.fee;
  const platformFee = 5;
  const totalAmount = Math.max(0, price - autoDiscount) + deliveryFee + platformFee;

  const nameEl = document.getElementById('itemName');
  if (nameEl) nameEl.innerText = name;

  const priceEl = document.getElementById('itemPrice');
  if (priceEl) priceEl.innerText = '₹' + price;

  const deliveryFeeEl = document.getElementById('invoiceDeliveryFee');
  if (deliveryFeeEl) {
    deliveryFeeEl.innerHTML = deliveryInfo.html;
  }

  const totalEl = document.getElementById('totalPrice');
  if (totalEl) totalEl.innerText = '₹' + totalAmount;

  resetRepeatDiscountState();

  const form = document.getElementById('checkoutForm');
  if (form) form.reset();

  // Load saved profile / previous order for instant frictionless checkout
  let savedProfile = null;
  try {
    savedProfile = JSON.parse(localStorage.getItem('jk_customer_profile') || 'null');
  } catch(e) {}

  if (!savedProfile) {
    const pastOrders = getOrders();
    if (pastOrders && pastOrders.length > 0) {
      const last = pastOrders[0];
      if (last.name && last.phone) {
        savedProfile = {
          name: last.name,
          phone: last.phone,
          city: last.address && last.address.includes('Srinagar') ? 'Srinagar' : (last.address && last.address.includes('Sopore') ? 'Sopore' : (last.address && last.address.includes('Baramulla') ? 'Baramulla' : 'Pattan')),
          address: last.address || ''
        };
      }
    }
  }

  // Pre-fill user name if logged in or from saved profile
  const user = getCurrentUser();
  const nameInput = document.getElementById('orderName');
  const phoneInput = document.getElementById('orderPhone');
  const pinInput = document.getElementById('orderPin');
  const citySelect = document.getElementById('orderCity');
  const addrInput = document.getElementById('orderAddress');

  const emailInput = document.getElementById('orderEmail');
  if (nameInput) {
    nameInput.value = (user && user.displayName) ? user.displayName : (savedProfile && savedProfile.name ? savedProfile.name : '');
  }
  if (phoneInput) {
    if (savedProfile && savedProfile.phone) {
      phoneInput.value = String(savedProfile.phone).replace('+91', '').trim();
    } else if (user && user.phoneNumber) {
      phoneInput.value = String(user.phoneNumber).replace('+91', '').trim();
    }
  }
  if (emailInput) {
    if (user && user.email) {
      emailInput.value = user.email;
    } else if (savedProfile && savedProfile.email) {
      emailInput.value = savedProfile.email;
    }
  }
  const savedDeliveryPin = (savedProfile && savedProfile.pin) || localStorage.getItem('jk_delivery_pincode');
  if (pinInput && savedDeliveryPin) {
    pinInput.value = savedDeliveryPin;
  }
  if (pinInput && pinInput.value) {
    handleKashmirPincodeLookup(pinInput.value);
  }
  if (citySelect && savedProfile && savedProfile.city) {
    citySelect.value = savedProfile.city;
  }
  if (addrInput && savedProfile && savedProfile.address) {
    addrInput.value = savedProfile.address;
  }

  // Real-time recalculation of delivery fee when customer updates PIN, city or address
  ['orderPin', 'orderCity', 'orderAddress'].forEach(id => {
    const el = document.getElementById(id);
    if (el && !el.dataset.deliveryFeeListener) {
      el.dataset.deliveryFeeListener = 'true';
      el.addEventListener('input', updateCheckoutInvoiceTotals);
      el.addEventListener('change', updateCheckoutInvoiceTotals);
    }
  });
  updateCheckoutInvoiceTotals();
  populatePincodeDatalist();
  renderCheckoutQuickTownPills();

  // Keep the customer on a payment method permitted for every item in this order.
  const codRadio = document.querySelector('input[name="paymentMethod"][value="cod"]');
  const onlineRadio = document.querySelector('input[name="paymentMethod"][value="online"]');
  const codLabel = document.getElementById('payMethodCodLabel');
  const onlineLabel = document.getElementById('payMethodOnlineLabel');
  const codAllowed = isCodAllowedForCheckout();
  const onlineAllowed = currentCheckoutPaymentMode !== 'cod';
  if (codRadio) {
    codRadio.disabled = !codAllowed;
    codRadio.checked = codAllowed;
  }
  if (onlineRadio) {
    onlineRadio.disabled = !onlineAllowed;
    onlineRadio.checked = !codAllowed && onlineAllowed;
  }
  if (codLabel) codLabel.style.display = 'flex';
  if (onlineLabel) onlineLabel.style.display = onlineAllowed ? 'flex' : 'none';
  togglePaymentMethod(codAllowed ? 'cod' : 'online');

  goToCheckoutStep(1);
  if (typeof loadSavedCheckoutAddressCard === 'function') loadSavedCheckoutAddressCard();

  const notesFields = document.getElementById('notesSpecificFields');
  const formFields = document.getElementById('formSpecificFields');
  const addressFields = document.getElementById('addressFields');

  if (notesFields) notesFields.style.display = 'none';
  if (formFields) formFields.style.display = 'none';
  if (addressFields) addressFields.style.display = 'none';

  const notesSub = document.getElementById('notesSubject');
  const formType = document.getElementById('digitalFormType');
  const addr = document.getElementById('orderAddress');

  if (notesSub) notesSub.removeAttribute('required');
  if (formType) formType.removeAttribute('required');
  if (addr) addr.removeAttribute('required');

  // Physical vs Digital Delivery:
  // All physical products (books, stationery, academic guides, novels, paper, copies, bundles, etc.) require delivery address & PIN!
  const isDigitalService = (category === 'form' || category === 'digital');

  if (!isDigitalService) {
    if (addressFields) addressFields.style.display = 'block';
    if (addr) addr.setAttribute('required', 'true');
  } else {
    if (formFields) formFields.style.display = 'block';
    if (formType) formType.setAttribute('required', 'true');
  }

  // Notes & Guides with specific subject
  if (category === 'notes' || category === 'both') {
    if (notesFields) notesFields.style.display = 'block';
    if (notesSub) notesSub.setAttribute('required', 'true');
  }

  // Dual service (physical book + online form)
  if (category === 'both') {
    if (formFields) formFields.style.display = 'block';
    if (formType) formType.setAttribute('required', 'true');
  }

  modal.classList.add('active');
  modal.scrollTop = 0;
  const detailsCard = modal.querySelector('.book-details-card');
  if (detailsCard) detailsCard.scrollTop = 0;
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// Mutex lock to strictly prevent duplicate / triple orders
let isOrderSubmissionInProgress = false;
let lastOrderSubmissionTimestamp = 0;

// 1-Click Buy Now (Cash on Delivery) - Frictionless Single Tap
function quickOneClickCodCheckout(btnEl, evt) {
  if (evt) {
    try { evt.preventDefault(); evt.stopPropagation(); } catch(e) {}
  }

  const now = Date.now();
  if (isOrderSubmissionInProgress || (now - lastOrderSubmissionTimestamp < 5000)) {
    console.warn("Order submission already in progress, ignoring duplicate tap.");
    return;
  }

  if (!isCodAllowedForCheckout()) {
    const pinVal = (document.getElementById('orderPin')?.value || '').trim();
    alert(`⚠️ 1-Click COD is dealt ONLY with PIN 193121 (Pattan Hub).\n\nFor PIN ${pinVal || 'other locations'}, please proceed with Online Payment (UPI / QR / Cards).`);
    const onlineRadio = document.querySelector('input[name="paymentMethod"][value="online"]');
    if (onlineRadio) {
      onlineRadio.checked = true;
      togglePaymentMethod('online');
    }
    goToCheckoutStep(3);
    return;
  }

  if (!validateCheckoutInputs()) {
    return;
  }

  isOrderSubmissionInProgress = true;
  lastOrderSubmissionTimestamp = now;

  const btn = btnEl || document.querySelector('.btn-1click-cod');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Placing Order...';
  }

  processCodOrder(true);
}

function closeCheckout() {
  if (document.documentElement.classList.contains('checkout-page-active')) {
    try {
      sessionStorage.removeItem('jk_checkout_return_url');
      sessionStorage.removeItem('jk_checkout_context');
    } catch (error) {
      console.error('Unable to clear the checkout session:', error);
    }
    if (history.state && history.state.jkStoreRoute === 'checkout') {
      history.back();
    } else {
      history.replaceState({}, '', 'store.html');
      syncStoreRouteFromLocation();
    }
    return;
  }

  const modal = document.getElementById('checkoutModal');
  if (modal) modal.classList.remove('active');
  resetRepeatDiscountState();
}

// --- REPEAT STUDENT ₹20 DISCOUNT (ONE-TIME ORDER ID VALIDATION) ---
function resetRepeatDiscountState() {
  activeRepeatDiscountAmount = 0;
  activeRedeemedPrevOrderId = null;
  const check = document.getElementById('haveOrderedBeforeCheck');
  if (check) check.checked = false;
  const formBox = document.getElementById('repeatCustomerFormFields');
  if (formBox) formBox.style.display = 'none';
  const msg = document.getElementById('repeatCouponMessage');
  if (msg) { msg.style.display = 'none'; msg.innerHTML = ''; }
  const prevOrderInput = document.getElementById('repeatPrevOrderId');
  if (prevOrderInput) { prevOrderInput.value = ''; prevOrderInput.disabled = false; }
  const couponInput = document.getElementById('repeatCouponCode');
  if (couponInput) { couponInput.value = ''; couponInput.disabled = false; }
  const applyBtn = document.getElementById('btnApplyRepeatCoupon');
  if (applyBtn) { 
    applyBtn.disabled = false; 
    applyBtn.innerHTML = '<i class="fa-solid fa-check-circle"></i> Verify & Apply ₹20 Off'; 
  }
  const discountRow = document.getElementById('invoiceRepeatDiscountRow');
  if (discountRow) discountRow.style.display = 'none';
  updateCheckoutInvoiceTotals();
}

function toggleRepeatCustomerReward(isChecked) {
  const formBox = document.getElementById('repeatCustomerFormFields');
  if (formBox) {
    formBox.style.display = isChecked ? 'block' : 'none';
  }
  if (!isChecked && activeRepeatDiscountAmount > 0) {
    removeRepeatDiscount();
  }
}

async function verifyAndApplyRepeatDiscount() {
  const orderIdInput = document.getElementById('repeatPrevOrderId');
  const couponInput = document.getElementById('repeatCouponCode');
  const msgEl = document.getElementById('repeatCouponMessage');

  if (!couponInput || !msgEl) return;

  const rawOrderId = orderIdInput ? orderIdInput.value.trim().toUpperCase() : '';
  const rawCoupon = couponInput.value.trim().toUpperCase();

  if (!rawCoupon) {
    activeRepeatDiscountAmount = 0;
    activeRedeemedCouponCode = null;
    activeRedeemedPrevOrderId = null;
    updateCheckoutInvoiceTotals();
    msgEl.style.display = 'block';
    msgEl.style.color = '#dc2626';
    msgEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Please enter your Coupon Code.';
    couponInput.focus();
    return;
  }

  // --- SPECIAL TARZOO SOPORE COMMUNITY REFERRAL PASS (10 FRIENDS) ---
  if (rawCoupon === 'HARISBHAT40') {
    const orderPin = (document.getElementById('orderPin')?.value || '').trim();
    const orderAddress = (document.getElementById('orderAddress')?.value || '').toLowerCase();
    const isSoporeArea = orderPin === '193201' || orderAddress.includes('tarzoo') || orderAddress.includes('sopore');

    if (orderPin && orderPin.length === 6 && !isSoporeArea) {
      activeRepeatDiscountAmount = 0;
      activeRedeemedCouponCode = null;
      activeRedeemedPrevOrderId = null;
      updateCheckoutInvoiceTotals();
      msgEl.style.display = 'block';
      msgEl.style.color = '#dc2626';
      msgEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Coupon <strong>HARISBHAT40</strong> is valid exclusively for students in <strong>Tarzoo Sopore (PIN: 193201)</strong>.';
      return;
    }

    const usedCount = Number(localStorage.getItem('jk_coupon_HARISBHAT40_count') || 0);
    if (usedCount >= 10) {
      activeRepeatDiscountAmount = 0;
      activeRedeemedCouponCode = null;
      activeRedeemedPrevOrderId = null;
      updateCheckoutInvoiceTotals();
      msgEl.style.display = 'block';
      msgEl.style.color = '#dc2626';
      msgEl.innerHTML = '<i class="fa-solid fa-ban"></i> Coupon <strong>HARISBHAT40</strong> has reached its maximum limit of 10 friend orders.';
      return;
    }

    activeRepeatDiscountAmount = Math.min(40, currentCheckoutPrice);
    activeRedeemedCouponCode = 'HARISBHAT40';
    activeRedeemedPrevOrderId = 'HARIS-FRIEND-' + (usedCount + 1);

    if (couponInput) couponInput.disabled = true;
    if (orderIdInput) orderIdInput.disabled = true;
    const applyBtn = document.getElementById('btnApplyRepeatCoupon');
    if (applyBtn) {
      applyBtn.disabled = true;
      applyBtn.innerHTML = '<i class="fa-solid fa-check"></i> ₹40 Applied';
    }

    msgEl.style.display = 'block';
    msgEl.style.color = '#16a34a';
    msgEl.innerHTML = `🎉 <strong>₹40 Tarzoo Sopore Referral Applied!</strong> (${10 - usedCount} uses left). Saved ₹${activeRepeatDiscountAmount}. <button type="button" onclick="removeRepeatDiscount()" style="background:none; border:none; color:#dc2626; text-decoration:underline; cursor:pointer; font-size:11px; margin-left:6px;">Remove</button>`;

    updateCheckoutInvoiceTotals();
    return;
  }

  // --- HARIS BHAT PERSONAL 1ST CUSTOMER PRIVILEGE PASS (₹50 OFF) ---
  if (rawCoupon === 'HARIS50' || rawCoupon === 'HARISBHAT50') {
    if (localStorage.getItem('jk_haris50_redeemed') === 'true') {
      activeRepeatDiscountAmount = 0;
      activeRedeemedCouponCode = null;
      activeRedeemedPrevOrderId = null;
      updateCheckoutInvoiceTotals();
      msgEl.style.display = 'block';
      msgEl.style.color = '#dc2626';
      msgEl.innerHTML = `<i class="fa-solid fa-ban"></i> Personal coupon <strong>${rawCoupon}</strong> has already been redeemed for its one-time ₹50 discount.`;
      return;
    }

    activeRepeatDiscountAmount = Math.min(50, currentCheckoutPrice);
    activeRedeemedCouponCode = 'HARIS50';
    activeRedeemedPrevOrderId = rawOrderId || 'JK-WA-1001';

    if (couponInput) couponInput.disabled = true;
    if (orderIdInput) orderIdInput.disabled = true;
    const applyBtn = document.getElementById('btnApplyRepeatCoupon');
    if (applyBtn) {
      applyBtn.disabled = true;
      applyBtn.innerHTML = '<i class="fa-solid fa-check"></i> ₹50 Applied';
    }

    msgEl.style.display = 'block';
    msgEl.style.color = '#16a34a';
    msgEl.innerHTML = `🎉 <strong>₹50 First Customer Privilege Applied!</strong> Saved ₹${activeRepeatDiscountAmount} on your order. <button type="button" onclick="removeRepeatDiscount()" style="background:none; border:none; color:#dc2626; text-decoration:underline; cursor:pointer; font-size:11px; margin-left:6px;">Remove</button>`;

    updateCheckoutInvoiceTotals();
    return;
  }

  // --- SPECIAL VIP PROMO (HUZAIFABASS@50) ---
  // Secret promo: Orders of ₹1,250 or above, ₹50 FLAT OFF, Max 10 redemptions, hidden from public listings
  if (rawCoupon === 'HUZAIFABASS@50' || rawCoupon === 'HUZAIFABASS50') {
    const currentVal = Number(currentCheckoutPrice) || 0;
    if (currentVal < 1250) {
      activeRepeatDiscountAmount = 0;
      activeRedeemedCouponCode = null;
      activeRedeemedPrevOrderId = null;
      updateCheckoutInvoiceTotals();
      msgEl.style.display = 'block';
      msgEl.style.color = '#dc2626';
      msgEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> Coupon <strong>${rawCoupon}</strong> is only valid on orders of ₹1,250 or above. (Current cart: ₹${currentVal})`;
      return;
    }

    const usedCount = Number(localStorage.getItem('jk_coupon_HUZAIFABASS50_count') || 0);
    if (usedCount >= 10) {
      activeRepeatDiscountAmount = 0;
      activeRedeemedCouponCode = null;
      activeRedeemedPrevOrderId = null;
      updateCheckoutInvoiceTotals();
      msgEl.style.display = 'block';
      msgEl.style.color = '#dc2626';
      msgEl.innerHTML = `<i class="fa-solid fa-ban"></i> Coupon <strong>${rawCoupon}</strong> has reached its maximum limit of 10 orders.`;
      return;
    }

    activeRepeatDiscountAmount = Math.min(50, currentVal);
    activeRedeemedCouponCode = 'HUZAIFABASS@50';
    activeRedeemedPrevOrderId = 'VIP-HUZAIFABASS-' + (usedCount + 1);

    if (couponInput) couponInput.disabled = true;
    if (orderIdInput) orderIdInput.disabled = true;
    const applyBtn = document.getElementById('btnApplyRepeatCoupon');
    if (applyBtn) {
      applyBtn.disabled = true;
      applyBtn.innerHTML = '<i class="fa-solid fa-check"></i> ₹50 Applied';
    }

    msgEl.style.display = 'block';
    msgEl.style.color = '#16a34a';
    msgEl.innerHTML = `🎉 <strong>₹50 Special Discount Applied!</strong> Saved ₹${activeRepeatDiscountAmount} on your order of ₹${currentVal}. <button type="button" onclick="removeRepeatDiscount()" style="background:none; border:none; color:#dc2626; text-decoration:underline; cursor:pointer; font-size:11px; margin-left:6px;">Remove</button>`;

    updateCheckoutInvoiceTotals();
    return;
  }

  // --- REPEAT CUSTOMER VOUCHER (STUDENT20) ---
  if (!rawOrderId) {
    activeRepeatDiscountAmount = 0;
    activeRedeemedCouponCode = null;
    activeRedeemedPrevOrderId = null;
    updateCheckoutInvoiceTotals();
    msgEl.style.display = 'block';
    msgEl.style.color = '#dc2626';
    msgEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Please enter your Previous Order ID.';
    if (orderIdInput) orderIdInput.focus();
    return;
  }

  // 1. Verify coupon code text (accepts STUDENT20, JKSTUDENT20, or any personalized student coupon ending with 20 e.g. HUZAI20)
  const isPersonalized20Coupon = (/^[A-Z0-9_\-]{3,}20$/.test(rawCoupon));
  if (rawCoupon !== 'STUDENT20' && rawCoupon !== 'JKSTUDENT20' && !isPersonalized20Coupon) {
    activeRepeatDiscountAmount = 0;
    activeRedeemedCouponCode = null;
    activeRedeemedPrevOrderId = null;
    updateCheckoutInvoiceTotals();
    msgEl.style.display = 'block';
    msgEl.style.color = '#dc2626';
    msgEl.innerHTML = '<i class="fa-solid fa-circle-xmark"></i> Invalid Coupon Code. Enter your personal coupon (e.g. <strong>' + rawCoupon + '</strong>) or <strong>STUDENT20</strong> with your Previous Order ID.';
    return;
  }

  // 2. Check if this Order ID has ALREADY been used/redeemed (Anti-Abuse)
  let redeemedList = [];
  try {
    redeemedList = JSON.parse(localStorage.getItem('jk_redeemed_repeat_coupons') || '[]');
  } catch(e) {}

  if (redeemedList.includes(rawOrderId)) {
    activeRepeatDiscountAmount = 0;
    activeRedeemedCouponCode = null;
    activeRedeemedPrevOrderId = null;
    updateCheckoutInvoiceTotals();
    msgEl.style.display = 'block';
    msgEl.style.color = '#dc2626';
    msgEl.innerHTML = `<i class="fa-solid fa-ban"></i> Order #${rawOrderId} has <strong>ALREADY redeemed</strong> its one-time ₹20 discount. It cannot be used again!`;
    return;
  }

  // Check if already used in any local orders
  const allExistingOrders = typeof getOrders === 'function' ? getOrders() : [];
  const alreadyUsedInOrders = allExistingOrders.some(ord => 
    String(ord.redeemedPrevOrderId || ord.verifiedPrevOrderId || '').toUpperCase() === rawOrderId
  );

  if (alreadyUsedInOrders) {
    activeRepeatDiscountAmount = 0;
    activeRedeemedCouponCode = null;
    activeRedeemedPrevOrderId = null;
    updateCheckoutInvoiceTotals();
    msgEl.style.display = 'block';
    msgEl.style.color = '#dc2626';
    msgEl.innerHTML = `<i class="fa-solid fa-ban"></i> Order #${rawOrderId} has already been used on a previous order.`;
    return;
  }

  // 3. Verify that the Order ID belongs to an ACTUAL existing purchase in the system
  const cleanId = rawOrderId.replace(/^#/, '').trim();
  let isValidOrder = false;

  const foundOrder = allExistingOrders.find(ord => {
    if (!ord || !ord.orderId) return false;
    const oid = String(ord.orderId).trim().toUpperCase().replace(/^#/, '');
    return oid === cleanId;
  });

  if (foundOrder) {
    isValidOrder = true;
  } else {
    try {
      const sellerOrders = JSON.parse(localStorage.getItem('jk_orders_db') || '[]');
      if (Array.isArray(sellerOrders)) {
        if (sellerOrders.some(ord => ord && ord.orderId && String(ord.orderId).trim().toUpperCase().replace(/^#/, '') === cleanId)) {
          isValidOrder = true;
        }
      }
    } catch(e) {}
  }

  // Live fallback check against Google Sheets (cross-device verification)
  if (!isValidOrder && typeof SCRIPT_URL !== 'undefined' && SCRIPT_URL) {
    msgEl.style.display = 'block';
    msgEl.style.color = '#2563eb';
    msgEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Checking Order ID in system records...';
    try {
      const resp = await fetch(SCRIPT_URL + '?action=get_orders&t=' + Date.now());
      const data = await resp.json();
      if (data && data.status === 'success' && Array.isArray(data.orders)) {
        const remoteOrder = data.orders.find(ro => {
          if (!ro || !ro.orderId) return false;
          return String(ro.orderId).trim().toUpperCase().replace(/^#/, '') === cleanId;
        });
        if (remoteOrder) {
          isValidOrder = true;
          let currentLocal = getOrders();
          const exists = currentLocal.find(cl => String(cl.orderId).toUpperCase() === String(remoteOrder.orderId).toUpperCase());
          if (!exists) {
            currentLocal.push({
              orderId: remoteOrder.orderId,
              txnId: remoteOrder.txnId || 'N/A',
              date: remoteOrder.timestamp || new Date().toLocaleDateString('en-IN'),
              timestamp: Date.now(),
              name: (remoteOrder.name && !remoteOrder.name.match(/^[6789]\d{9}$/)) ? remoteOrder.name : 'Student',
              phone: remoteOrder.phone || '',
              address: remoteOrder.address || 'Baramulla, J&K',
              product: remoteOrder.product || 'Study Hub Purchase',
              amount: parseFloat(remoteOrder.amount) || 0,
              status: remoteOrder.status || 'Confirmed'
            });
            saveOrders(currentLocal);
          }
        }
      }
    } catch(err) {
      console.warn("Live order check fallback error:", err);
    }
  }

  // STRICT REQUIREMENT: Order ID MUST exist in the system's order records!
  if (!isValidOrder) {
    activeRepeatDiscountAmount = 0;
    activeRedeemedCouponCode = null;
    activeRedeemedPrevOrderId = null;
    updateCheckoutInvoiceTotals();
    msgEl.style.display = 'block';
    msgEl.style.color = '#dc2626';
    msgEl.innerHTML = `<i class="fa-solid fa-circle-xmark"></i> Order #${rawOrderId} not found in our records. Only students who have previously ordered can claim this ₹20 discount!`;
    return;
  }

  // 4. Calculate ₹20 flat discount on item price
  activeRepeatDiscountAmount = Math.min(20, currentCheckoutPrice);
  activeRedeemedPrevOrderId = rawOrderId;

  orderIdInput.disabled = true;
  couponInput.disabled = true;
  const applyBtn = document.getElementById('btnApplyRepeatCoupon');
  if (applyBtn) {
    applyBtn.disabled = true;
    applyBtn.innerHTML = '<i class="fa-solid fa-check"></i> ₹20 Applied';
  }

  msgEl.style.display = 'block';
  msgEl.style.color = '#16a34a';
  msgEl.innerHTML = `🎉 <strong>₹20 Student Discount Verified!</strong> Saved ₹${activeRepeatDiscountAmount}. <button type="button" onclick="removeRepeatDiscount()" style="background:none; border:none; color:#dc2626; text-decoration:underline; cursor:pointer; font-size:11px; margin-left:6px;">Remove</button>`;

  updateCheckoutInvoiceTotals();
}

function removeRepeatDiscount() {
  activeRepeatDiscountAmount = 0;
  activeRedeemedPrevOrderId = null;

  const orderIdInput = document.getElementById('repeatPrevOrderId');
  const couponInput = document.getElementById('repeatCouponCode');
  const msgEl = document.getElementById('repeatCouponMessage');
  const applyBtn = document.getElementById('btnApplyRepeatCoupon');

  if (orderIdInput) { orderIdInput.disabled = false; }
  if (couponInput) { couponInput.disabled = false; }
  if (applyBtn) {
    applyBtn.disabled = false;
    applyBtn.innerHTML = '<i class="fa-solid fa-check-circle"></i> Verify & Apply ₹20 Off';
  }
  if (msgEl) {
    msgEl.style.display = 'none';
    msgEl.innerHTML = '';
  }

  updateCheckoutInvoiceTotals();
}

function updateCheckoutInvoiceTotals() {
  const deliveryInfo = getCheckoutDeliveryInfo();
  const deliveryFee = deliveryInfo.fee;
  const platformFee = 5;

  const autoDiscount = (Number(currentCheckoutPrice) >= JK_MEGA_OFFER_THRESHOLD) ? JK_MEGA_OFFER_DISCOUNT : 0;
  const repeatDiscount = Number(activeRepeatDiscountAmount) || 0;
  const finalPrice = Math.max(0, currentCheckoutPrice - repeatDiscount - autoDiscount);

  // Base Order Amount (Item Price + Delivery Fee + Platform Fee - Discounts)
  // This is shown cleanly on Step 2 (Order Summary) BEFORE the customer chooses their payment method.
  const baseOrderAmount = finalPrice + deliveryFee + platformFee;

  // Strict COD Policy: ONLY PIN 193121 allows Cash on Delivery
  const codAllowed = isCodAllowedForCheckout();
  const onlineAllowed = currentCheckoutPaymentMode !== 'cod';
  const codRadio = document.querySelector('input[name="paymentMethod"][value="cod"]');
  const onlineRadio = document.querySelector('input[name="paymentMethod"][value="online"]');
  const codLabel = document.getElementById('payMethodCodLabel');
  const onlineLabel = document.getElementById('payMethodOnlineLabel');
  const codBadge = document.getElementById('payMethodCodBadge');
  const codDesc = document.getElementById('payMethodCodDesc');
  const currentPin = (document.getElementById('orderPin')?.value || '').trim();

  if (onlineRadio) {
    onlineRadio.disabled = !onlineAllowed;
    if (!onlineAllowed && onlineRadio.checked) onlineRadio.checked = false;
  }
  if (onlineLabel) {
    onlineLabel.style.display = onlineAllowed ? 'flex' : 'none';
  }

  // If COD is blocked (either Prepaid-only product or non-193121 PIN), disable COD radio and switch to Online when allowed
  if (!codAllowed) {
    if (codRadio) {
      codRadio.disabled = true;
      if (codRadio.checked) {
        codRadio.checked = false;
        if (onlineAllowed && onlineRadio) {
          onlineRadio.checked = true;
          togglePaymentMethod('online');
          return;
        }
      }
    }
    if (codLabel) {
      codLabel.classList.remove('selected-cod');
      codLabel.style.opacity = '0.78';
      codLabel.style.cursor = 'not-allowed';
      codLabel.style.border = '1.5px solid #cbd5e1';
      codLabel.style.background = '#f8fafc';
    }
    if (codBadge) {
      codBadge.innerHTML = currentCheckoutPaymentMode === 'prepaid'
        ? '<i class="fa-solid fa-lock"></i> Online Only'
        : '<i class="fa-solid fa-lock"></i> PIN 193121 Only';
      codBadge.style.background = '#e2e8f0';
      codBadge.style.color = '#334155';
      codBadge.style.border = '1px solid #cbd5e1';
    }
    if (codDesc) {
      const pinMsg = currentPin ? `PIN ${currentPin}` : 'this location';
      if (currentCheckoutPaymentMode === 'prepaid') {
        codDesc.innerHTML = `<span style="font-weight:700;"><i class="fa-solid fa-lock"></i> Locked for Online Payment.</span> This item is available via Prepaid Online.`;
      } else if (!onlineAllowed) {
        codDesc.innerHTML = `<span style="font-weight:700;"><i class="fa-solid fa-lock"></i> Locked for ${pinMsg}.</span> Cash on Delivery is available for <strong>PIN 193121</strong> (Pattan Hub) only.`;
      } else {
        codDesc.innerHTML = `<span style="font-weight:700;"><i class="fa-solid fa-lock"></i> Locked for ${pinMsg}.</span> Cash on Delivery is available for <strong>PIN 193121</strong> (Pattan Hub). Please pay online.`;
      }
    }
  } else {
    if (codRadio) {
      codRadio.disabled = false;
    }
    if (codLabel) {
      codLabel.style.opacity = '1';
      codLabel.style.cursor = 'pointer';
      const isCodChecked = codRadio ? codRadio.checked : false;
      if (isCodChecked) {
        codLabel.classList.add('selected-cod');
        codLabel.style.border = '2px solid #16a34a';
        codLabel.style.background = '#fbfdfb';
      } else {
        codLabel.classList.remove('selected-cod');
        codLabel.style.border = '1.5px solid #cbd5e1';
        codLabel.style.background = '#ffffff';
      }
    }
  }

  const methodRadio = document.querySelector('input[name="paymentMethod"]:checked');
  const isCod = codAllowed && methodRadio ? (methodRadio.value === 'cod') : false;
  const codFee = isCod ? (Number(deliveryInfo.codFee) || 0) : 0;

  // Step 3 Total includes COD charges only if the customer chooses Cash on Delivery
  const step3Total = isCod ? (baseOrderAmount + codFee) : baseOrderAmount;

  const deliveryFeeEl = document.getElementById('invoiceDeliveryFee');
  if (deliveryFeeEl) {
    deliveryFeeEl.innerHTML = deliveryInfo.html;
  }

  // Remove/hide COD row from Step 2 summary
  const codRow = document.getElementById('invoiceCodRow');
  if (codRow) {
    codRow.style.display = 'none';
  }

  const discountRow = document.getElementById('invoiceRepeatDiscountRow');
  const discountAmtEl = document.getElementById('invoiceRepeatDiscountAmount');
  if (discountRow && discountAmtEl) {
    if (activeRepeatDiscountAmount > 0) {
      discountRow.style.display = 'flex';
      discountAmtEl.innerText = `-₹${activeRepeatDiscountAmount}`;
    } else {
      discountRow.style.display = 'none';
    }
  }

  // Automatic ₹100 discount row for orders >= ₹3,499
  const autoDiscountRow = document.getElementById('invoiceAutoDiscountRow');
  const autoDiscountAmtEl = document.getElementById('invoiceAutoDiscountAmount');
  if (autoDiscountRow && autoDiscountAmtEl) {
    if (autoDiscount > 0) {
      autoDiscountRow.style.display = 'flex';
      autoDiscountAmtEl.innerText = `-₹${autoDiscount}`;
    } else {
      autoDiscountRow.style.display = 'none';
    }
  }

  // Step 2 Total: Clean base order price (WITHOUT premature COD charges)
  const totalEl = document.getElementById('totalPrice');
  if (totalEl) totalEl.innerText = '₹' + baseOrderAmount;

  // Step 3: Final Payable Amount Badge
  const payStepBadge = document.getElementById('payStepTotalBadge');
  if (payStepBadge) payStepBadge.innerText = '₹' + step3Total;

  // Step 3: Dynamic Breakdown Subtext under Final Amount
  const paySubtext = document.getElementById('payStepTotalSubtext');
  if (paySubtext) {
    if (isCod) {
      paySubtext.innerHTML = (codFee > 0)
        ? `Order: ₹${baseOrderAmount} + Doorstep COD Fee: ₹${codFee} &bull; Pay at doorstep`
        : `Free doorstep delivery &bull; ₹0 COD Fee`;
    } else {
      paySubtext.innerHTML = (codFee > 0)
        ? `Order: ₹${baseOrderAmount} &bull; <strong style="color:#166534;">Saved ₹${codFee} on COD charges!</strong>`
        : `Instant confirmation &bull; Priority fast dispatch`;
    }
  }

  // Step 3: Update badges and descriptions on COD vs Online payment cards
  const onlineBadge = document.getElementById('payMethodOnlineBadge');
  const onlineDesc = document.getElementById('payMethodOnlineDesc');
  const noticeLabel = document.getElementById('step3BreakdownLabel');
  const noticeAmount = document.getElementById('step3BreakdownAmount');

  if (codAllowed) {
    if (codBadge) {
      if (codFee > 0) {
        codBadge.innerHTML = `+₹${codFee} COD Fee`;
        codBadge.style.background = '#fef3c7';
        codBadge.style.color = '#b45309';
        codBadge.style.border = '1px solid #fde68a';
      } else {
        codBadge.innerHTML = `FREE COD`;
        codBadge.style.background = '#dcfce7';
        codBadge.style.color = '#16a34a';
        codBadge.style.border = 'none';
      }
    }

    if (codDesc) {
      codDesc.innerHTML = (codFee > 0)
        ? `Doorstep cash collection & handling: <strong style="color:#b45309;">+₹${codFee}</strong> (Inspect parcel at doorstep)`
        : `Inspect your parcel before paying cash or scanning UPI (₹0 extra)`;
    }
  }

  if (onlineBadge) {
    if (codFee > 0) {
      onlineBadge.innerHTML = `SAVE ₹${codFee} &bull; ₹0 COD`;
      onlineBadge.style.background = '#dcfce7';
      onlineBadge.style.color = '#15803d';
      onlineBadge.style.border = '1px solid #86efac';
    } else {
      onlineBadge.innerHTML = `₹0 Extra`;
      onlineBadge.style.background = '#eff6ff';
      onlineBadge.style.color = '#1e40af';
      onlineBadge.style.border = 'none';
    }
  }

  if (onlineDesc) {
    onlineDesc.innerHTML = (codFee > 0)
      ? `Instant confirmation &bull; <strong style="color:#16a34a;">Save ₹${codFee}</strong> (Zero cash handling charge for prepaid)`
      : `Instant confirmation & priority fast dispatch`;
  }

  if (noticeLabel && noticeAmount) {
    if (isCod) {
      noticeLabel.innerHTML = `<span><i class="fa-solid fa-hand-holding-dollar"></i> Doorstep Cash Handling Fee:</span>`;
      noticeAmount.innerHTML = (codFee > 0) ? `<span style="color:#b45309; font-weight:800;">+₹${codFee} (Total: ₹${step3Total})</span>` : `<span style="color:#16a34a; font-weight:800;">FREE (₹0)</span>`;
    } else {
      noticeLabel.innerHTML = `<span><i class="fa-solid fa-circle-check" style="color:#16a34a;"></i> Online Payment Mode:</span>`;
      noticeAmount.innerHTML = (codFee > 0) ? `<span style="color:#16a34a; font-weight:800;">₹0 COD Fee (Saved ₹${codFee}!)</span>` : `<span style="color:#16a34a; font-weight:800;">₹0 Extra</span>`;
    }
  }

  updateCheckoutPageSummary(deliveryInfo, autoDiscount + repeatDiscount, step3Total, isCod ? codFee : 0);
}

function updateCheckoutPageSummary(deliveryInfo, discount, total, codFee) {
  const itemsContainer = document.getElementById('checkoutPageSummaryItems');
  const items = isCartCheckoutSession
    ? getCart().map(item => ({
        name: item.name,
        quantity: parseInt(item.qty, 10) || 1,
        amount: Number(item.price) * (parseInt(item.qty, 10) || 1),
        regularAmount: (Number(item.comboRegularPrice) > Number(item.price) ? Number(item.comboRegularPrice) : Number(item.price)) * (parseInt(item.qty, 10) || 1)
      }))
    : [{ name: currentCheckoutProduct, quantity: 1, amount: Number(currentCheckoutPrice), regularAmount: Number(currentCheckoutPrice) }];

  if (itemsContainer) {
    itemsContainer.replaceChildren();
    items.forEach(item => {
      const row = document.createElement('div');
      row.className = 'checkout-page-summary-item';
      const name = document.createElement('span');
      name.textContent = item.quantity > 1 ? `${item.name} × ${item.quantity}` : item.name;
      const amount = document.createElement('strong');
      amount.textContent = `₹${item.amount}`;
      row.append(name, amount);
      itemsContainer.appendChild(row);
    });
  }

  const subtotal = items.reduce((sum, item) => sum + item.amount, 0);
  const totalQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const mrpSavings = items.reduce((sum, item) => sum + Math.max(0, item.regularAmount - item.amount), 0);
  const totalSavings = (Number(discount) || 0) + mrpSavings;

  const countLabel = document.getElementById('jkCkPriceCountLabel');
  if (countLabel) countLabel.textContent = `Price (${totalQty} ${totalQty === 1 ? 'item' : 'items'})`;

  const subtotalEl = document.getElementById('checkoutPageSubtotal');
  const discountRow = document.getElementById('checkoutPageDiscountRow');
  const discountEl = document.getElementById('checkoutPageDiscount');
  const deliveryEl = document.getElementById('checkoutPageDelivery');
  const codFeeRow = document.getElementById('checkoutPageCodFeeRow');
  const codFeeEl = document.getElementById('checkoutPageCodFee');
  const paymentEl = document.getElementById('checkoutPagePayment');
  const totalEl = document.getElementById('checkoutPageTotal');
  const savingsBanner = document.getElementById('jkCkSavingsBanner');
  const savingsText = document.getElementById('jkCkSavingsText');
  const mobileTotalVal = document.getElementById('jkCkMobileTotalVal');

  if (subtotalEl) subtotalEl.textContent = `₹${subtotal}`;
  if (discountRow) {
    discountRow.hidden = discount <= 0;
    discountRow.style.display = discount <= 0 ? 'none' : 'flex';
  }
  if (discountEl) discountEl.textContent = `−₹${discount}`;
  if (deliveryEl) {
    deliveryEl.textContent = deliveryInfo.fee === 0 ? 'FREE' : `₹${deliveryInfo.fee}`;
    deliveryEl.className = deliveryInfo.fee === 0 ? 'jk-ck-green-val' : '';
  }
  if (codFeeRow) {
    codFeeRow.hidden = codFee <= 0;
    codFeeRow.style.display = codFee <= 0 ? 'none' : 'flex';
  }
  if (codFeeEl) codFeeEl.textContent = `₹${codFee}`;
  const selectedPayment = document.querySelector('input[name="paymentMethod"]:checked')?.value;
  if (paymentEl) paymentEl.textContent = selectedPayment === 'online' ? 'UPI / Online' : 'Cash on Delivery';
  if (totalEl) totalEl.textContent = `₹${total}`;
  if (mobileTotalVal) mobileTotalVal.textContent = `₹${total}`;

  const submitOrderBtn = document.getElementById('submitOrderBtn');
  if (submitOrderBtn) {
    submitOrderBtn.innerHTML = selectedPayment === 'online'
      ? `<i class="fa-solid fa-lock"></i> Proceed to Pay Online • ₹${total}`
      : `<i class="fa-solid fa-hand-holding-dollar"></i> Place Order (Cash on Delivery) • ₹${total}`;
  }

  if (savingsBanner && savingsText) {
    if (totalSavings > 0) {
      savingsBanner.style.display = 'flex';
      savingsText.textContent = `You will save ₹${totalSavings} on this order`;
    } else {
      savingsBanner.style.display = 'none';
    }
  }

  renderCheckoutStep2Items();
}

function renderCheckoutStep2Items() {
  const container = document.getElementById('checkoutStep2Items');
  if (!container) return;
  const deliveryInfo = typeof getCheckoutDeliveryInfo === 'function' ? getCheckoutDeliveryInfo() : { fee: 0, districtName: 'Pattan' };
  const zoneLabel = (deliveryInfo.districtName || 'Kashmir').split('(')[0].trim();
  const etaText = deliveryInfo.fee === 0
    ? `Free Delivery to ${zoneLabel}`
    : `Delivery to ${zoneLabel} (₹${deliveryInfo.fee})`;

  if (isCartCheckoutSession) {
    const cart = getCart();
    container.replaceChildren();
    cart.forEach((item, index) => {
      const qty = parseInt(item.qty, 10) || 1;
      const unitPrice = Number(item.price) || 0;
      const mrp = Number(item.comboRegularPrice) > unitPrice ? Number(item.comboRegularPrice) : 0;

      const row = document.createElement('div');
      row.className = 'jk-ck-item-row';

      const img = document.createElement('img');
      img.className = 'jk-ck-item-thumb';
      img.src = item.image || item.img || 'images/icon.svg';
      img.alt = item.name || 'Product';

      const info = document.createElement('div');
      info.className = 'jk-ck-item-info';

      const title = document.createElement('h4');
      title.className = 'jk-ck-item-title';
      title.textContent = item.name || 'Store Item';

      const eta = document.createElement('div');
      eta.className = 'jk-ck-item-eta';
      eta.innerHTML = `<i class="fa-solid fa-truck-fast"></i> ${etaText}`;

      const priceRow = document.createElement('div');
      priceRow.className = 'jk-ck-item-price-row';
      const priceSpan = document.createElement('span');
      priceSpan.className = 'jk-ck-item-price';
      priceSpan.textContent = `₹${unitPrice}`;
      priceRow.appendChild(priceSpan);
      if (mrp > 0) {
        const mrpSpan = document.createElement('span');
        mrpSpan.className = 'jk-ck-item-mrp';
        mrpSpan.textContent = `₹${mrp}`;
        priceRow.appendChild(mrpSpan);
      }

      const actions = document.createElement('div');
      actions.className = 'jk-ck-item-actions';

      const stepper = document.createElement('div');
      stepper.className = 'jk-ck-qty-stepper';
      const minusBtn = document.createElement('button');
      minusBtn.type = 'button';
      minusBtn.className = 'jk-ck-qty-btn';
      minusBtn.textContent = '−';
      minusBtn.setAttribute('aria-label', `Decrease quantity of ${item.name}`);
      minusBtn.onclick = () => updateCheckoutItemQty(index, -1);

      const qtyVal = document.createElement('span');
      qtyVal.className = 'jk-ck-qty-val';
      qtyVal.textContent = String(qty);

      const plusBtn = document.createElement('button');
      plusBtn.type = 'button';
      plusBtn.className = 'jk-ck-qty-btn';
      plusBtn.textContent = '+';
      plusBtn.setAttribute('aria-label', `Increase quantity of ${item.name}`);
      plusBtn.onclick = () => updateCheckoutItemQty(index, 1);

      stepper.append(minusBtn, qtyVal, plusBtn);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'jk-ck-remove-btn';
      removeBtn.innerHTML = '<i class="fa-solid fa-trash-can"></i> Remove';
      removeBtn.onclick = () => removeCheckoutItem(index);

      actions.append(stepper, removeBtn);
      info.append(title, eta, priceRow, actions);

      const lineTotal = document.createElement('div');
      lineTotal.className = 'jk-ck-item-line-total';
      lineTotal.textContent = `₹${unitPrice * qty}`;

      row.append(img, info, lineTotal);
      container.appendChild(row);
    });
    return;
  }

  container.innerHTML = `
    <div class="jk-ck-item-row">
      <img class="jk-ck-item-thumb" src="images/icon.svg" alt="Order item">
      <div class="jk-ck-item-info">
        <h4 class="jk-ck-item-title">${safeEscape(currentCheckoutProduct || 'Order Item')}</h4>
        <div class="jk-ck-item-eta"><i class="fa-solid fa-truck-fast"></i> ${etaText}</div>
        <div class="jk-ck-item-price-row">
          <span class="jk-ck-item-price">₹${Number(currentCheckoutPrice) || 0}</span>
        </div>
      </div>
      <div class="jk-ck-item-line-total">₹${Number(currentCheckoutPrice) || 0}</div>
    </div>
  `;
}

function updateCheckoutItemQty(index, delta) {
  const cart = getCart();
  if (!cart[index]) return;
  const nextQty = (parseInt(cart[index].qty, 10) || 1) + delta;
  if (nextQty <= 0) {
    removeCheckoutItem(index);
    return;
  }
  cart[index].qty = nextQty;
  saveCart(cart);
  syncCartStateIntoCheckout(cart);
}

function removeCheckoutItem(index) {
  const cart = getCart();
  if (!cart[index]) return;
  cart.splice(index, 1);
  saveCart(cart);
  if (!cart.length) {
    closeCheckout();
    return;
  }
  syncCartStateIntoCheckout(cart);
}

function syncCartStateIntoCheckout(cart) {
  let total = 0;
  const names = [];
  cart.forEach(item => {
    const q = parseInt(item.qty, 10) || 1;
    total += Number(item.price) * q;
    names.push(`${item.name} (x${q})`);
  });
  currentCheckoutPrice = total;
  currentCheckoutProduct = `Cart Order [${names.join(', ')}]`;
  updateCheckoutReviewData();
  updateCheckoutInvoiceTotals();
}

const JK_SAVED_ADDRESS_KEY = 'jk_saved_checkout_address_v1';

function saveCheckoutAddressToStorage() {
  try {
    const payload = {
      name: (document.getElementById('orderName')?.value || '').trim(),
      phone: (document.getElementById('orderPhone')?.value || '').trim(),
      city: document.getElementById('orderCity')?.value || '',
      pin: (document.getElementById('orderPin')?.value || '').trim(),
      address: (document.getElementById('orderAddress')?.value || '').trim(),
      area: (document.getElementById('orderArea')?.value || '').trim(),
      landmark: (document.getElementById('orderLandmark')?.value || '').trim(),
      altPhone: (document.getElementById('orderAltPhone')?.value || '').trim(),
      addressType: document.getElementById('orderAddressType')?.value || 'Home',
      email: (document.getElementById('orderEmail')?.value || '').trim()
    };
    if (payload.name && payload.phone && payload.address) {
      localStorage.setItem(JK_SAVED_ADDRESS_KEY, JSON.stringify(payload));
    }
  } catch (e) { /* ignore storage errors */ }
}

function loadSavedCheckoutAddressCard() {
  const box = document.getElementById('jkCkSavedAddressBox');
  if (!box) return;
  try {
    const saved = JSON.parse(localStorage.getItem(JK_SAVED_ADDRESS_KEY) || 'null');
    if (!saved || !saved.name || !saved.phone || !saved.address) {
      box.style.display = 'none';
      return;
    }
    const addrParts = [saved.address, saved.area, saved.landmark].filter(Boolean).join(', ');
    const cleanTown = getCleanCheckoutTownLabel(saved.city, saved.pin);
    const typeTag = saved.addressType ? ` <span style="background:#e5e7eb;color:#374151;font-size:10px;padding:1px 6px;border-radius:4px;margin-left:4px;">${safeEscape(saved.addressType)}</span>` : '';
    box.style.display = 'flex';
    box.innerHTML = `
      <div class="jk-ck-saved-addr-meta">
        <div style="font-size:11px;font-weight:800;color:#2874f0;text-transform:uppercase;margin-bottom:3px;">Saved Delivery Address${typeTag}</div>
        <strong>${safeEscape(saved.name)}</strong> &bull; ${safeEscape(saved.phone)}<br>
        <span style="color:#4b5563;">${safeEscape(addrParts)}${cleanTown ? ', ' + safeEscape(cleanTown) : ''} - <strong>${safeEscape(saved.pin || '')}</strong></span>
      </div>
      <div class="jk-ck-saved-addr-actions">
        <button type="button" class="jk-ck-btn-use-saved" onclick="applySavedCheckoutAddress()">Deliver Here</button>
      </div>
    `;
  } catch (e) {
    box.style.display = 'none';
  }
}

function applySavedCheckoutAddress() {
  try {
    const saved = JSON.parse(localStorage.getItem(JK_SAVED_ADDRESS_KEY) || 'null');
    if (!saved) return;
    if (document.getElementById('orderName')) document.getElementById('orderName').value = saved.name || '';
    if (document.getElementById('orderPhone')) document.getElementById('orderPhone').value = saved.phone || '';
    if (document.getElementById('orderCity') && saved.city) document.getElementById('orderCity').value = saved.city;
    if (document.getElementById('orderPin') && saved.pin) {
      document.getElementById('orderPin').value = saved.pin;
      if (typeof handleKashmirPincodeLookup === 'function') handleKashmirPincodeLookup(saved.pin);
    }
    if (document.getElementById('orderAddress')) document.getElementById('orderAddress').value = saved.address || '';
    if (document.getElementById('orderArea')) document.getElementById('orderArea').value = saved.area || '';
    if (document.getElementById('orderLandmark')) document.getElementById('orderLandmark').value = saved.landmark || '';
    if (document.getElementById('orderAltPhone')) document.getElementById('orderAltPhone').value = saved.altPhone || '';
    if (typeof selectCheckoutAddressType === 'function') selectCheckoutAddressType(saved.addressType || 'Home');
    if (document.getElementById('orderEmail') && saved.email) document.getElementById('orderEmail').value = saved.email;
    updateCheckoutInvoiceTotals();
    goToStep2();
  } catch (e) { /* ignore */ }
}

function setCheckoutFieldError(inputId, errId, show) {
  const input = document.getElementById(inputId);
  const err = document.getElementById(errId);
  if (input) input.classList.toggle('jk-ck-invalid', Boolean(show));
  if (err) err.classList.toggle('visible', Boolean(show));
}

function clearCheckoutFieldError(inputId) {
  const map = {
    orderName: 'errOrderName',
    orderPhone: 'errOrderPhone',
    orderPin: 'errOrderPin',
    orderAddress: 'errOrderAddress',
    orderArea: 'errOrderArea'
  };
  setCheckoutFieldError(inputId, map[inputId], false);
}

function triggerMobileCheckoutAction() {
  if (currentCheckoutStep === 1) goToStep2();
  else if (currentCheckoutStep === 2) goToStep3();
  else handlePaymentSubmit();
}

function updateChecklist() {
  const formType = document.getElementById('digitalFormType').value;
  const list = document.getElementById('checklistItems');
  if (!list) return;

  if (formType === 'Scholarship') {
    list.innerHTML = '<li>Aadhar Card</li><li>Income Certificate</li><li>Previous Year Marks Card</li><li>Bank Passbook Photo</li>';
  } else if (formType === 'JKBOSE Registration') {
    list.innerHTML = '<li>Passport Size Photo</li><li>DOB Certificate</li><li>Aadhar Card</li>';
  } else if (formType === 'College Admission') {
    list.innerHTML = '<li>12th Marks Card</li><li>Migration Certificate</li><li>Category Certificate (if any)</li>';
  }
}

// ========================================================
// 3-STEP CHECKOUT WIZARD CONTROLLER
// Step 1: Contact & Address
// Step 2: Order & Price Summary (Review)
// Step 3: Payment Choice (Cash on Delivery / Online)
// ========================================================
let currentCheckoutStep = 1;

function validateCheckoutInputs() {
  const selectedPaymentMethod = document.querySelector('input[name="paymentMethod"]:checked')?.value;
  if ((currentCheckoutPaymentMode === 'cod' && selectedPaymentMethod !== 'cod') ||
      (currentCheckoutPaymentMode === 'prepaid' && selectedPaymentMethod !== 'online')) {
    alert(`This product can only be ordered using ${currentCheckoutPaymentMode === 'cod' ? 'Cash on Delivery' : 'prepaid online payment'}.`);
    return false;
  }

  // Strict Policy: ONLY PIN 193121 (Pattan Hub) is dealt with Cash on Delivery (COD)
  const pinInput = document.getElementById('orderPin');
  const cleanPin = pinInput ? pinInput.value.trim().replace(/[^0-9]/g, '') : '';
  if (selectedPaymentMethod === 'cod' && cleanPin !== '193121') {
    alert(`⚠️ Cash on Delivery (COD) is available ONLY for PIN 193121 (Pattan Hub).\n\nOrders for PIN ${cleanPin || 'other locations'} cannot be placed via COD. Please choose Online Payment (UPI / QR / Cards).`);
    const onlineRadio = document.querySelector('input[name="paymentMethod"][value="online"]');
    if (onlineRadio) {
      onlineRadio.checked = true;
      togglePaymentMethod('online');
    }
    goToCheckoutStep(3);
    return false;
  }

  const nameInput = document.getElementById('orderName');
  const phoneInput = document.getElementById('orderPhone');
  const name = nameInput ? nameInput.value.trim() : '';
  const phone = phoneInput ? phoneInput.value.trim() : '';

  setCheckoutFieldError('orderName', 'errOrderName', false);
  setCheckoutFieldError('orderPhone', 'errOrderPhone', false);
  setCheckoutFieldError('orderPin', 'errOrderPin', false);
  setCheckoutFieldError('orderAddress', 'errOrderAddress', false);
  setCheckoutFieldError('orderArea', 'errOrderArea', false);

  if (!name) {
    setCheckoutFieldError('orderName', 'errOrderName', true);
    goToCheckoutStep(1);
    if (nameInput) nameInput.focus();
    return false;
  }

  let cleanPhone = phone.replace(/[^0-9]/g, '');
  if (cleanPhone.startsWith('91') && cleanPhone.length === 12) {
    cleanPhone = cleanPhone.slice(2);
  } else if (cleanPhone.startsWith('0') && cleanPhone.length === 11) {
    cleanPhone = cleanPhone.slice(1);
  }

  if (cleanPhone.length !== 10 || !/^[6-9]/.test(cleanPhone)) {
    setCheckoutFieldError('orderPhone', 'errOrderPhone', true);
    goToCheckoutStep(1);
    if (phoneInput) phoneInput.focus();
    return false;
  }
  if (phoneInput) phoneInput.value = cleanPhone;

  const isPhysical = (currentCheckoutCategory !== 'form' && currentCheckoutCategory !== 'digital');
  if (isPhysical) {
    const addrInput = document.getElementById('orderAddress');
    const pinInput = document.getElementById('orderPin');
    const cleanPinVal = pinInput ? pinInput.value.trim().replace(/[^0-9]/g, '') : '';
    if (pinInput) pinInput.value = cleanPinVal;
    if (typeof validateDistrictPincodeMatch === 'function' ? !validateDistrictPincodeMatch(true) : cleanPinVal.length !== 6) {
      goToCheckoutStep(1);
      if (pinInput) pinInput.focus();
      return false;
    }
    if (!addrInput || !addrInput.value.trim()) {
      setCheckoutFieldError('orderAddress', 'errOrderAddress', true);
      goToCheckoutStep(1);
      if (addrInput) addrInput.focus();
      return false;
    }
    const areaInput = document.getElementById('orderArea');
    if (areaInput && !areaInput.value.trim()) {
      setCheckoutFieldError('orderArea', 'errOrderArea', true);
      goToCheckoutStep(1);
      areaInput.focus();
      return false;
    }
  }

  const notesFields = document.getElementById('notesSpecificFields');
  if (notesFields && notesFields.style.display !== 'none') {
    const notesSub = document.getElementById('notesSubject');
    if (notesSub && notesSub.hasAttribute('required') && !notesSub.value.trim()) {
      alert("Please enter the specific subject for your notes.");
      goToCheckoutStep(1);
  if (typeof loadSavedCheckoutAddressCard === 'function') loadSavedCheckoutAddressCard();
      notesSub.focus();
      return false;
    }
  }

  const formFields = document.getElementById('formSpecificFields');
  if (formFields && formFields.style.display !== 'none') {
    const formType = document.getElementById('digitalFormType');
    if (formType && formType.hasAttribute('required') && !formType.value) {
      alert("Please select which form you want us to fill.");
      goToCheckoutStep(1);
  if (typeof loadSavedCheckoutAddressCard === 'function') loadSavedCheckoutAddressCard();
      formType.focus();
      return false;
    }
  }

  return true;
}

function goToCheckoutStep(step) {
  if (step === 2 || step === 3) {
    if (!validateCheckoutInputs()) return;
    if (typeof saveCheckoutAddressToStorage === 'function') saveCheckoutAddressToStorage();
  }

  currentCheckoutStep = step;

  // Toggle step containers
  const s1 = document.getElementById('step1');
  const s2 = document.getElementById('step2');
  const s3 = document.getElementById('step3');
  if (s1) s1.style.display = (step === 1) ? 'block' : 'none';
  if (s2) s2.style.display = (step === 2) ? 'block' : 'none';
  if (s3) s3.style.display = (step === 3) ? 'block' : 'none';

  // Flipkart / Amazon Accordion Cards
  const card1 = document.getElementById('checkoutStep1Card');
  const card2 = document.getElementById('checkoutStep2Card');
  const card3 = document.getElementById('checkoutStep3Card');
  if (card1) {
    card1.classList.toggle('is-active', step === 1);
    card1.classList.toggle('is-completed', step > 1);
  }
  if (card2) {
    card2.classList.toggle('is-active', step === 2);
    card2.classList.toggle('is-completed', step > 2);
  }
  if (card3) {
    card3.classList.toggle('is-active', step === 3);
    card3.classList.remove('is-completed');
  }

  // Collapsed summary bars
  const sum1 = document.getElementById('jkCkStep1Summary');
  if (sum1 && step > 1) {
    const n = (document.getElementById('orderName')?.value || '').trim();
    const p = (document.getElementById('orderPhone')?.value || '').trim();
    const a = getComposedCheckoutAddressLine();
    const pin = (document.getElementById('orderPin')?.value || '').trim();
    const c = getCleanCheckoutTownLabel(document.getElementById('orderCity')?.value, pin);
    const addrType = document.getElementById('orderAddressType')?.value || 'Home';
    const hasCity = c && a.toLowerCase().includes(c.toLowerCase());
    const addrText = hasCity ? a : `${a}${c ? ', ' + c : ''}`;
    sum1.innerHTML = `<strong>${safeEscape(n)}</strong> &bull; +91 ${safeEscape(p)} <span style="background:#f3f4f6;color:#374151;font-size:11px;font-weight:700;padding:1px 7px;border-radius:4px;margin-left:6px;">${safeEscape(addrType)}</span><br><span style="color:#6b7280;">${safeEscape(addrText)}${pin ? ' - <strong>' + safeEscape(pin) + '</strong>' : ''}</span>`;
  }

  const sum2 = document.getElementById('jkCkStep2Summary');
  if (sum2 && step > 2) {
    const countText = document.getElementById('jkCkPriceCountLabel')?.textContent || 'Order items';
    const totalText = document.getElementById('checkoutPageTotal')?.textContent || '';
    sum2.innerHTML = `<strong>${safeEscape(countText)}</strong> &bull; Total: <strong>${safeEscape(totalText)}</strong>`;
  }

  // Mobile sticky bar button label
  const mobileBtn = document.getElementById('jkCkMobileActionBtn');
  if (mobileBtn) {
    mobileBtn.textContent = step === 1 ? 'Deliver to this Address' : step === 2 ? 'Continue' : 'Place Order';
  }

  // Backward compatibility support for old progressStep elements
  const p1 = document.getElementById('progressStep1');
  const p2 = document.getElementById('progressStep2');
  if (p1) p1.classList.toggle('active-step', step === 1);
  if (p2) p2.classList.toggle('active-step', step >= 2);

  // Stepper Tabs & Progress line
  const tab1 = document.getElementById('stepperTab1');
  const tab2 = document.getElementById('stepperTab2');
  const tab3 = document.getElementById('stepperTab3');
  const line = document.getElementById('checkoutStepperProgress');

  if (tab1) {
    tab1.classList.toggle('active', step === 1);
    tab1.classList.toggle('completed', step > 1);
    const circle1 = tab1.querySelector('.step-circle');
    if (circle1) circle1.innerHTML = step > 1 ? '<i class="fa-solid fa-check"></i>' : '1';
  }
  if (tab2) {
    tab2.classList.toggle('active', step === 2);
    tab2.classList.toggle('completed', step > 2);
    const circle2 = tab2.querySelector('.step-circle');
    if (circle2) circle2.innerHTML = step > 2 ? '<i class="fa-solid fa-check"></i>' : '2';
  }
  if (tab3) {
    tab3.classList.toggle('active', step === 3);
    tab3.classList.toggle('completed', false);
    const circle3 = tab3.querySelector('.step-circle');
    if (circle3) circle3.innerHTML = '3';
  }

  if (line) {
    line.style.width = step === 1 ? '0%' : step === 2 ? '50%' : '100%';
  }

  // Update modal header title
  const titleEl = document.getElementById('checkoutTitle');
  if (titleEl) {
    if (step === 1) titleEl.innerText = "1. Delivery Address";
    else if (step === 2) titleEl.innerText = "2. Order Summary";
    else if (step === 3) titleEl.innerText = "3. Payment Options";
  }

  // Populate Review Details on Step 2 & 3
  updateCheckoutReviewData();
  updateCheckoutInvoiceTotals();

  // Scroll card to top
  const card = document.querySelector('.checkout-card');
  if (card) card.scrollTop = 0;
}

function updateCheckoutReviewData() {
  const nameInput = document.getElementById('orderName');
  const phoneInput = document.getElementById('orderPhone');
  const citySelect = document.getElementById('orderCity');
  const pinInput = document.getElementById('orderPin');
  const addrInput = document.getElementById('orderAddress');

  const rName = document.getElementById('reviewCustomerName');
  const rPhone = document.getElementById('reviewCustomerPhone');
  const rAddr = document.getElementById('reviewCustomerAddress');
  const rItem = document.getElementById('reviewItemName');
  const rSub = document.getElementById('reviewItemSubDetails');
  const payStepTotal = document.getElementById('payStepTotalBadge');

  if (rName && nameInput) rName.innerText = nameInput.value.trim() || 'Student';
  if (rPhone && phoneInput) rPhone.innerHTML = `<i class="fa-brands fa-whatsapp" style="color:#25d366;"></i> +91 ${phoneInput.value.trim()}`;
  
  if (rAddr) {
    const isPhysical = (currentCheckoutCategory !== 'form' && currentCheckoutCategory !== 'digital');
    if (isPhysical) {
      let street = getComposedCheckoutAddressLine();
      const rawCity = citySelect ? citySelect.value : '';
      const pin = pinInput ? pinInput.value.trim() : '';
      const cleanCity = getCleanCheckoutTownLabel(rawCity, pin);

      // Avoid duplicating district or PIN if already present in street text
      if (pin) {
        street = street.replace(new RegExp(`[,\\s-]*${pin}\\b`, 'gi'), '');
      }
      if (cleanCity) {
        street = street.replace(new RegExp(`[,\\s-]*${cleanCity}\\b.*$`, 'gi'), '');
      }
      street = street.replace(/,\s*$/, '').trim();

      rAddr.innerHTML = `<i class="fa-solid fa-location-dot" style="color:#ef4444;"></i> ${street ? street + ', ' : ''}<strong>${cleanCity || rawCity}</strong> &bull; PIN: <strong>${pin}</strong>`;
    } else {
      rAddr.innerHTML = `<i class="fa-solid fa-cloud-arrow-down" style="color:#2563eb;"></i> Digital Service (Instant WhatsApp / Online Delivery)`;
    }
  }

  if (rItem) rItem.innerText = currentCheckoutProduct || 'Item';

  if (rSub) {
    let subInfo = [];
    const notesClass = document.getElementById('notesClass');
    const notesSub = document.getElementById('notesSubject');
    if (notesSub && notesSub.value.trim()) {
      subInfo.push(`📚 Subject: ${notesSub.value.trim()}${notesClass ? ' (' + notesClass.value + ')' : ''}`);
    }
    const formType = document.getElementById('digitalFormType');
    if (formType && formType.value) {
      subInfo.push(`📋 Form: ${formType.value}`);
    }
    rSub.innerHTML = subInfo.join('<br>') || '';
  }

  const totalEl = document.getElementById('totalPrice');
  if (payStepTotal && totalEl) {
    payStepTotal.innerText = totalEl.innerText;
  }
}

function goToStep2() {
  goToCheckoutStep(2);
}

function backToStep1() {
  goToCheckoutStep(1);
  if (typeof loadSavedCheckoutAddressCard === 'function') loadSavedCheckoutAddressCard();
}

function goToStep3() {
  goToCheckoutStep(3);
}

function backToStep2() {
  goToCheckoutStep(2);
}

// --- PAYMENT METHOD TOGGLE (ONLINE VS CASH ON DELIVERY) ---
function togglePaymentMethod(method) {
  // If attempting to choose COD when blocked (Prepaid-only product or PIN other than 193121), block it immediately
  if (method === 'cod' && !isCodAllowedForCheckout()) {
    const pinVal = (document.getElementById('orderPin')?.value || '').trim();
    if (currentCheckoutPaymentMode === 'prepaid') {
      alert('⚠️ This product is Prepaid Online Only.\n\nCash on Delivery is disabled for this item. Please proceed with Online Payment (UPI / QR / Cards).');
    } else {
      alert(`⚠️ Cash on Delivery (COD) is available ONLY for PIN 193121 (Pattan Hub).\n\nOrders for PIN ${pinVal || 'other locations'} cannot be placed via COD. Please proceed with Online Payment (UPI / QR / Cards).`);
    }
    const onlineRadio = document.querySelector('input[name="paymentMethod"][value="online"]');
    if (onlineRadio && currentCheckoutPaymentMode !== 'cod') onlineRadio.checked = true;
    const codRadio = document.querySelector('input[name="paymentMethod"][value="cod"]');
    if (codRadio) codRadio.checked = false;
    method = 'online';
  }

  const onlineLabel = document.getElementById('payMethodOnlineLabel');
  const codLabel = document.getElementById('payMethodCodLabel');
  const submitBtn = document.getElementById('submitOrderBtn');
  const note = document.getElementById('checkoutFooterNote');

  const deliveryInfo = getCheckoutDeliveryInfo();
  const deliveryFee = deliveryInfo.fee;
  const platformFee = 5;
  const autoDiscount = (Number(currentCheckoutPrice) >= JK_MEGA_OFFER_THRESHOLD) ? JK_MEGA_OFFER_DISCOUNT : 0;
  const finalPrice = Math.max(0, currentCheckoutPrice - (activeRepeatDiscountAmount || 0) - autoDiscount);
  const baseOrderAmount = finalPrice + deliveryFee + platformFee;
  const codFee = Number(deliveryInfo.codFee) || 0;

  if (method === 'cod') {
    if (onlineLabel) {
      onlineLabel.classList.remove('selected-online');
      onlineLabel.style.border = '1.5px solid #cbd5e1';
      onlineLabel.style.background = '#ffffff';
    }
    if (codLabel) {
      codLabel.classList.add('selected-cod');
      codLabel.style.border = '2px solid #16a34a';
      codLabel.style.background = '#fbfdfb';
    }
    const totalWithCod = baseOrderAmount + codFee;
    if (submitBtn) {
      submitBtn.innerHTML = `<i class="fa-solid fa-hand-holding-dollar"></i> Confirm Order (Cash on Delivery) • ₹${totalWithCod}`;
      submitBtn.style.backgroundColor = '#16a34a';
    }
    if (note) {
      note.innerHTML = '<i class="fa-solid fa-truck-fast" style="color:#16a34a;"></i> Pay cash or UPI scan at your doorstep when books arrive!';
    }
  } else {
    if (onlineLabel) {
      onlineLabel.classList.add('selected-online');
      onlineLabel.style.border = '2px solid #2563eb';
      onlineLabel.style.background = '#f8faff';
    }
    if (codLabel) {
      codLabel.classList.remove('selected-cod');
      codLabel.style.border = '1.5px solid #cbd5e1';
      codLabel.style.background = '#ffffff';
    }
    if (submitBtn) {
      submitBtn.innerHTML = `<i class="fa-solid fa-lock"></i> Proceed to Pay Online • ₹${baseOrderAmount}`;
      submitBtn.style.backgroundColor = '#2563eb';
    }
    if (note) {
      note.innerHTML = '<i class="fa-solid fa-shield-halved" style="color:#2563eb;"></i> 100% Genuine Books • Priority Fast Dispatch';
    }
  }

  // Instantly re-calculate totals and Step 3 labels
  updateCheckoutInvoiceTotals();
}

function handlePaymentSubmit() {
  const termsCheck = document.getElementById('checkoutTermsAgreementCheck');
  if (termsCheck && !termsCheck.checked) {
    alert("⚠️ Mandatory Agreement Required:\n\nPlease check the box acknowledging the Terms & Conditions and customized order policy before confirming your order.");
    termsCheck.focus();
    return;
  }
  const method = document.querySelector('input[name="paymentMethod"]:checked') ? document.querySelector('input[name="paymentMethod"]:checked').value : 'online';
  if (method === 'cod') {
    processCodOrder();
  } else {
    startRazorpayPayment();
  }
}

function processCodOrder(isFromQuick) {
  if (!isCodAllowedForCheckout()) {
    const pinVal = (document.getElementById('orderPin')?.value || '').trim();
    alert(`⚠️ Cash on Delivery (COD) is available ONLY for PIN 193121 (Pattan Hub).\n\nOrders for PIN ${pinVal || 'other areas'} must be paid online via UPI/Card.`);
    isOrderSubmissionInProgress = false;
    const onlineRadio = document.querySelector('input[name="paymentMethod"][value="online"]');
    if (onlineRadio) {
      onlineRadio.checked = true;
      togglePaymentMethod('online');
    }
    return;
  }

  if (!validateCheckoutInputs()) {
    isOrderSubmissionInProgress = false;
    const btn1 = document.querySelector('.btn-1click-cod');
    if (btn1) {
      btn1.disabled = false;
      btn1.innerHTML = '<i class="fa-solid fa-hand-holding-dollar"></i> 1-Click COD';
    }
    return;
  }

  const now = Date.now();
  if (!isFromQuick) {
    if (isOrderSubmissionInProgress || (now - lastOrderSubmissionTimestamp < 5000)) {
      console.warn("Order already being processed.");
      return;
    }
    isOrderSubmissionInProgress = true;
    lastOrderSubmissionTimestamp = now;
  }

  const btn = document.getElementById('submitOrderBtn');
  if (btn) {
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Confirming COD Order...';
    btn.disabled = true;
  }
  const btn1 = document.querySelector('.btn-1click-cod');
  if (btn1) {
    btn1.disabled = true;
    btn1.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Confirming...';
  }

  processOrder('Cash on Delivery', 'Confirmed (Cash on Delivery)');
}

// --- RAZORPAY INTEGRATION ---
function startRazorpayPayment() {
  if (!validateCheckoutInputs()) return;

  const nameInput = document.getElementById('orderName');
  const phoneInput = document.getElementById('orderPhone');
  const name = nameInput ? nameInput.value.trim() : '';
  const phone = phoneInput ? phoneInput.value.trim() : '';
  const deliveryInfo = getCheckoutDeliveryInfo();
  const deliveryFee = deliveryInfo.fee;
  const autoDiscount = (Number(currentCheckoutPrice) >= JK_MEGA_OFFER_THRESHOLD) ? JK_MEGA_OFFER_DISCOUNT : 0;
  const finalItemPrice = Math.max(0, currentCheckoutPrice - (activeRepeatDiscountAmount || 0) - autoDiscount);
  const totalPaid = finalItemPrice + deliveryFee + 5;

  const btn = document.getElementById('submitOrderBtn');
  if (btn) {
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Opening Razorpay...';
    btn.disabled = true;
  }

  if (typeof Razorpay === 'undefined') {
    alert("Razorpay payment gateway is still loading. Please check your internet connection or choose Cash on Delivery.");
    if (btn) {
      btn.innerHTML = `<i class="fa-solid fa-lock"></i> Proceed to Pay Online • ₹${totalPaid}`;
      btn.disabled = false;
    }
    return;
  }

  const emailInput = document.getElementById('orderEmail');
  const email = emailInput ? emailInput.value.trim() : '';

  const options = {
    "key": RAZORPAY_KEY,
    "amount": Math.round(totalPaid * 100),
    "currency": "INR",
    "name": "JK Study Hub",
    "description": (currentCheckoutProduct || 'Book & Study Supplies').substring(0, 250),
    "image": "https://jkstudyhub.online/images/icon-192.png",
    "handler": function (response) {
      const txnId = response.razorpay_payment_id;
      if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verifying & Saving...';
      processOrder(txnId, 'Confirmed (Paid Online)');
    },
    "prefill": {
      "name": name,
      "contact": phone,
      "email": email
    },
    "theme": {
      "color": "#2563eb"
    },
    "modal": {
      "ondismiss": function() {
        if (btn) {
          btn.innerHTML = `<i class="fa-solid fa-lock"></i> Proceed to Pay Online • ₹${totalPaid}`;
          btn.disabled = false;
        }
      }
    }
  };

  try {
    const rzp = new Razorpay(options);
    rzp.on('payment.failed', function (resp) {
      alert("Payment Failed: " + ((resp && resp.error && resp.error.description) ? resp.error.description : "Payment could not be completed"));
      if (btn) {
        btn.innerHTML = `<i class="fa-solid fa-lock"></i> Proceed to Pay Online • ₹${totalPaid}`;
        btn.disabled = false;
      }
    });
    rzp.open();
  } catch(e) {
    console.error("Razorpay open error:", e);
    alert("Razorpay checkout failed to open: " + (e.message || "Please check internet or choose COD."));
    if (btn) {
      btn.innerHTML = `<i class="fa-solid fa-lock"></i> Proceed to Pay Online • ₹${totalPaid}`;
      btn.disabled = false;
    }
  }
}

// --- ORDER COMPLETION & BACKEND LOGGING ---
function generateUnifiedOrderId() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `JK-${y}${m}${d}-${rand}`;
}

function processOrder(txnId, customStatus) {
  const name = (document.getElementById('orderName')?.value || '').trim() || 'Student';
  const phone = (document.getElementById('orderPhone')?.value || '').trim();

  let house = '';
  let area = '';
  let landmark = '';
  let town = '';
  let district = '';
  let pincode = '';
  let addressType = '';
  let altPhone = '';
  let finalAddress = 'Digital Service (No physical delivery)';
  let finalProductDesc = currentCheckoutProduct || 'Study Hub Item';

  const isPhysical = (currentCheckoutCategory !== 'form' && currentCheckoutCategory !== 'digital');
  if (isPhysical) {
    house = (document.getElementById('orderAddress')?.value || '').trim();
    area = (document.getElementById('orderArea')?.value || '').trim();
    landmark = (document.getElementById('orderLandmark')?.value || '').trim();
    pincode = (document.getElementById('orderPin')?.value || '').trim() || '193121';
    const rawCity = document.getElementById('orderCity') ? document.getElementById('orderCity').value : 'Pattan';
    town = getCleanCheckoutTownLabel(rawCity, pincode);
    district = rawCity || town || 'Baramulla';
    const street = getComposedCheckoutAddressLine();
    addressType = (document.getElementById('orderAddressType')?.value || '').trim() || 'Home';
    altPhone = (document.getElementById('orderAltPhone')?.value || '').trim();
    const hasCity = town && street.toLowerCase().includes(town.toLowerCase());
    finalAddress = hasCity ? `${street} - PIN: ${pincode}` : `${street}, ${town} - PIN: ${pincode}`;
    if (addressType) finalAddress += ` (${addressType})`;
    if (altPhone) finalAddress += ` | Alt: ${altPhone}`;

    if (currentCheckoutCategory === 'notes' || currentCheckoutCategory === 'both') {
      const cls = document.getElementById('notesClass') ? document.getElementById('notesClass').value : '';
      const sub = document.getElementById('notesSubject') ? document.getElementById('notesSubject').value : '';
      finalProductDesc += ` [${cls} - ${sub}]`;
    }
  }

  if (currentCheckoutCategory === 'form' || currentCheckoutCategory === 'both') {
    const formSelected = document.getElementById('digitalFormType') ? document.getElementById('digitalFormType').value : '';
    const filesCount = document.getElementById('formAttachments') ? document.getElementById('formAttachments').files.length : 0;
    finalProductDesc += ` [Form: ${formSelected}, Files: ${filesCount}]`;
  }

  // Build complete itemized cart array
  let orderItems = [];
  if (isCartCheckoutSession && typeof getCart === 'function') {
    const cart = getCart();
    if (Array.isArray(cart) && cart.length > 0) {
      orderItems = cart.map(c => ({
        title: String(c.name || c.title || 'Study Hub Item').trim(),
        qty: Math.max(1, parseInt(c.qty, 10) || 1),
        price: Number(c.price) || 0,
        mrp: Number(c.comboRegularPrice || c.mrp || c.price) || 0
      }));
      finalProductDesc = orderItems.map(i => i.qty > 1 ? `${i.title} (x${i.qty})` : i.title).join(', ');
    }
  }
  if (orderItems.length === 0) {
    orderItems = [{
      title: String(finalProductDesc || 'Study Hub Item').trim(),
      qty: 1,
      price: Number(currentCheckoutPrice) || 0,
      mrp: Number(currentCheckoutPrice) || 0
    }];
  }
  const totalQty = orderItems.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);

  const deliveryInfo = getCheckoutDeliveryInfo();
  const deliveryFee = Number(deliveryInfo.fee) || 0;
  const platformFee = 5;
  const isCod = (customStatus && customStatus.includes('Cash on Delivery')) || txnId === 'Cash on Delivery' || String(txnId).startsWith('COD') || String(txnId).toUpperCase().includes('CASH');
  const codFee = isCod ? (Number(deliveryInfo.codFee) || 0) : 0;
  const subtotal = Number(currentCheckoutPrice) || orderItems.reduce((s, i) => s + (i.price * i.qty), 0);
  const autoDiscount = (subtotal >= JK_MEGA_OFFER_THRESHOLD) ? JK_MEGA_OFFER_DISCOUNT : 0;
  const totalDiscount = (Number(activeRepeatDiscountAmount) || 0) + autoDiscount;
  const finalItemPrice = Math.max(0, subtotal - totalDiscount);
  const totalPaid = Math.max(0, finalItemPrice + deliveryFee + platformFee + codFee);

  const schoolName = '';
  const studentClass = '';

  const cleanTxnId = isCod ? 'Cash on Delivery' : (txnId || 'Prepaid Online');
  const orderStatus = 'PENDING';
  const combinedProduct = `${finalProductDesc} | Total: ₹${totalPaid} | ${isCod ? 'Payment: Cash on Delivery (Pay at Doorstep)' : 'TXN: ' + cleanTxnId}`;

  // 1. SAVE LOCALLY TO ORDERS HISTORY IMMEDIATELY!
  const user = getCurrentUser();
  const emailInput = document.getElementById('orderEmail');
  const explicitEmail = emailInput ? emailInput.value.trim().toLowerCase() : '';
  const orderEmail = explicitEmail || (user && user.email ? user.email.toLowerCase() : null);

  const newOrderId = generateUnifiedOrderId();
  const deliveryOtp = getOrderDeliveryOtp({ orderId: newOrderId });
  const nowIso = new Date().toISOString();
  const nowEpoch = Date.now();
  const readableDateTime = new Date(nowEpoch).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) + ' at ' + new Date(nowEpoch).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  // Check if product is attributed to Brand Ambassador
  let ambassadorAttribution = '';
  try {
    const allCustom = Array.isArray(CUSTOM_PRODUCTS) ? CUSTOM_PRODUCTS : [];
    const matchedCustom = allCustom.find(cp => cp && (cp.name === currentCheckoutProduct || cp.title === currentCheckoutProduct));
    if (matchedCustom && (matchedCustom.isAmbassadorProduct || matchedCustom.ambassadorEmail || (matchedCustom.uploader && matchedCustom.uploader.startsWith('ambassador:')))) {
      ambassadorAttribution = matchedCustom.ambassadorEmail || (matchedCustom.uploader ? matchedCustom.uploader.replace('ambassador:', '') : 'ambassador');
    }
  } catch(e) {}

  const orderRecord = {
    orderId: newOrderId,
    createdAt: nowIso,
    dateTime: readableDateTime,
    date: readableDateTime,
    timestamp: nowEpoch,
    customerName: name,
    name: name,
    phone: phone,
    alternatePhone: altPhone,
    email: orderEmail || '',
    house: house,
    area: area,
    landmark: landmark,
    town: town,
    district: district,
    pincode: pincode,
    addressType: addressType,
    fullAddress: finalAddress,
    address: finalAddress,
    items: orderItems,
    product: finalProductDesc,
    quantity: totalQty,
    qty: totalQty,
    subtotal: subtotal,
    discount: totalDiscount,
    deliveryCharge: deliveryFee,
    deliveryFee: deliveryFee,
    codFee: codFee,
    platformFee: platformFee,
    totalAmount: totalPaid,
    amount: totalPaid,
    paymentMode: isCod ? 'COD' : 'UPI',
    paymentMethod: isCod ? 'cod' : 'prepaid',
    txnId: cleanTxnId,
    deliveryOtp: deliveryOtp,
    source: 'Online Store',
    ambassadorEmail: ambassadorAttribution || '',
    isAmbassadorOrder: Boolean(ambassadorAttribution),
    schoolName: schoolName || '',
    studentClass: studentClass || '',
    userEmail: orderEmail,
    status: orderStatus
  };

  // Live stock auto-deduction
  try {
    const rawStock = localStorage.getItem('jk_stock_overrides');
    if (rawStock) {
      const stockMap = JSON.parse(rawStock);
      Object.keys(stockMap).forEach(pName => {
        if (finalProductDesc && finalProductDesc.toLowerCase().includes(pName.toLowerCase())) {
          if (stockMap[pName].qty !== undefined && Number(stockMap[pName].qty) > 0) {
            stockMap[pName].qty = Number(stockMap[pName].qty) - 1;
            if (stockMap[pName].qty <= 0) {
              stockMap[pName].status = 'out_of_stock';
            } else if (stockMap[pName].qty <= 5) {
              stockMap[pName].status = 'low_stock';
            }
          }
        }
      });
      localStorage.setItem('jk_stock_overrides', JSON.stringify(stockMap));
      if (typeof applyStockOverridesToStorefront === 'function') {
        applyStockOverridesToStorefront();
      }
    }
  } catch(e) {}

  if (activeRepeatDiscountAmount > 0) {
    orderRecord.discount = activeRepeatDiscountAmount;
    orderRecord.repeatCoupon = activeRedeemedCouponCode || 'STUDENT20';
    orderRecord.redeemedPrevOrderId = activeRedeemedPrevOrderId || 'N/A';

    if (activeRedeemedCouponCode === 'HARISBHAT40') {
      const c = Number(localStorage.getItem('jk_coupon_HARISBHAT40_count') || 0);
      localStorage.setItem('jk_coupon_HARISBHAT40_count', String(c + 1));
    } else if (activeRedeemedCouponCode === 'HUZAIFABASS@50' || activeRedeemedCouponCode === 'HUZAIFABASS50') {
      const c = Number(localStorage.getItem('jk_coupon_HUZAIFABASS50_count') || 0);
      localStorage.setItem('jk_coupon_HUZAIFABASS50_count', String(c + 1));
    } else if (activeRedeemedCouponCode === 'HARIS50' || activeRedeemedCouponCode === 'HARISBHAT50') {
      localStorage.setItem('jk_haris50_redeemed', 'true');
    } else if (activeRedeemedPrevOrderId) {
      try {
        let redeemedList = JSON.parse(localStorage.getItem('jk_redeemed_repeat_coupons') || '[]');
        if (!redeemedList.includes(activeRedeemedPrevOrderId)) {
          redeemedList.push(activeRedeemedPrevOrderId);
          localStorage.setItem('jk_redeemed_repeat_coupons', JSON.stringify(redeemedList));
        }
      } catch(e) {}
    }
  }

  let orders = getOrders();
  orders.unshift(orderRecord);
  saveOrders(orders);

  if (window.JKAnalytics) {
    JKAnalytics.trackOrder(orderRecord.orderId, totalPaid, combinedProduct);
  }

  // 2. PRIMARY CLOUD WRITE: Save directly to Firebase Firestore (Single Source of Truth)
  try {
    if (typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
      firebase.firestore().collection('orders').doc(orderRecord.orderId).set(orderRecord)
        .catch(err => console.error('Firestore order save failed:', err));
    }
  } catch (fbErr) {
    console.error('Firestore order dispatch error:', fbErr);
  }

  // 3. OPTIONAL LEGACY BACKUP TO GOOGLE SHEETS WEB APP (exact legacy column keys expected by Apps Script)
  const formData = new FormData();
  formData.append('name', name);
  formData.append('phone', phone);
  if (orderEmail) {
    formData.append('email', orderEmail);
  }
  formData.append('address', finalAddress);
  formData.append('product', finalProductDesc);
  formData.append('order_id', orderRecord.orderId);
  formData.append('txn_id', cleanTxnId);
  formData.append('payment_method', isCod ? 'Cash on Delivery' : 'Prepaid Online');
  formData.append('delivery_otp', deliveryOtp);
  formData.append('amount', String(totalPaid));
  formData.append('status', orderStatus);
  if (activeRepeatDiscountAmount > 0) {
    formData.append('discount', '₹' + activeRepeatDiscountAmount);
    formData.append('repeat_coupon', `${activeRedeemedCouponCode || 'PROMO'} (${activeRedeemedPrevOrderId || 'N/A'})`);
  }

  // Reset coupon state after successful submission
  resetRepeatDiscountState();

  // Save customer profile for future instant 1-Click checkout
  try {
    const profile = {
      name: name,
      phone: phone,
      email: orderEmail,
      city: document.getElementById('orderCity') ? document.getElementById('orderCity').value : 'Pattan',
      pin: document.getElementById('orderPin') ? document.getElementById('orderPin').value : '193121',
      address: document.getElementById('orderAddress') ? document.getElementById('orderAddress').value : ''
    };
    localStorage.setItem('jk_customer_profile', JSON.stringify(profile));
  } catch(e) {}

  fetch(SCRIPT_URL, { method: 'POST', body: formData, mode: 'no-cors' })
    .catch((err) => {
      console.error('Order Google Sheets sync failed:', err);
    })
    .then(() => {
      if (isCartCheckoutSession) {
        localStorage.removeItem('jk_cart');
        localStorage.removeItem('cart');
        updateNavBadges();
        if (typeof renderCartPage === 'function') {
          renderCartPage();
        }
      }

      closeCheckout();
      if (typeof closeCartDrawer === 'function') {
        closeCartDrawer();
      }
      const btn = document.getElementById('submitOrderBtn');
      if (btn) {
        btn.innerHTML = 'Pay Securely Online';
        btn.disabled = false;
        btn.style.backgroundColor = '#2563eb';
      }

      setTimeout(() => {
        isOrderSubmissionInProgress = false;
        const oneClickBtn = document.querySelector('.btn-1click-cod');
        if (oneClickBtn) {
          oneClickBtn.disabled = false;
          oneClickBtn.innerHTML = '<i class="fa-solid fa-hand-holding-dollar"></i> 1-Click COD';
        }
      }, 2000);

      // If on orders page, re-render
      if (typeof renderOrdersPage === 'function') {
        if (typeof renderAccountOrders === 'function') { renderAccountOrders(); }
      }

      showOrderConfirmationModal(orderRecord, isCod);
    })
    .catch(err => {
      closeCheckout();
      if (typeof closeCartDrawer === 'function') {
        closeCartDrawer();
      }
      setTimeout(() => {
        isOrderSubmissionInProgress = false;
        const oneClickBtn = document.querySelector('.btn-1click-cod');
        if (oneClickBtn) {
          oneClickBtn.disabled = false;
          oneClickBtn.innerHTML = '<i class="fa-solid fa-hand-holding-dollar"></i> 1-Click COD';
        }
      }, 2000);
      showOrderConfirmationModal(orderRecord, isCod);
    });
}

// Helper: Safe string escape for UI rendering
function safeEscape(str) {
  return String(str || '').replace(/[&<>"']/g, function(m) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
  });
}

// Add a delivery-check prompt to product cards without promising an unverified date.
function injectStoreDeliveryBadges() {
  if (typeof document === 'undefined') return;
  const cards = document.querySelectorAll('.book-product-card');
  cards.forEach(card => {
    if (!card.querySelector('.delivery-estimate-badge')) {
      const info = card.querySelector('.product-info');
      if (info) {
        const badge = document.createElement('div');
        badge.className = 'delivery-estimate-badge';
        badge.innerHTML = '<i class="fa-solid fa-truck-fast"></i> Check delivery options at checkout';
        const desc = info.querySelector('.product-desc');
        if (desc) {
          info.insertBefore(badge, desc);
        } else {
          const footer = info.querySelector('.product-footer');
          if (footer) info.insertBefore(badge, footer);
          else info.appendChild(badge);
        }
      }
    }
  });
}

// --- ORDER CONFIRMATION & WHATSAPP TRACKING MODAL ---
function showOrderConfirmationModal(orderRecord, isCod) {
  let modal = document.getElementById('orderSuccessModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'orderSuccessModal';
    modal.className = 'scanner-modal-backdrop';
    modal.style.cssText = 'position:fixed; inset:0; background:rgba(15,23,42,0.7); z-index:99999; display:flex; align-items:center; justify-content:center; padding:15px; box-sizing:border-box; backdrop-filter:blur(4px);';
    document.body.appendChild(modal);
  }

  // Send formatted order slip to JK Study Hub Dispatch (+91 9622605714)
  const waReceiptText = `*📦 NEW ORDER CONFIRMATION - JK STUDY HUB*%0A%0A` +
    `Hello JK Study Hub! I have placed an order on your website:%0A%0A` +
    `🆔 *Order ID:* ${orderRecord.orderId}%0A` +
    `📖 *Item:* ${encodeURIComponent(orderRecord.product)}%0A` +
    `💵 *Total Amount:* ₹${orderRecord.amount} (${isCod ? 'Cash on Delivery - Pay at Doorstep' : 'Prepaid Online'})%0A` +
    `👤 *Student Name:* ${encodeURIComponent(orderRecord.name)}%0A` +
    `📞 *Phone Number:* ${encodeURIComponent(orderRecord.phone)}%0A` +
    `📍 *Delivery Address:* ${encodeURIComponent(orderRecord.address)}%0A` +
    `🚚 *Delivery timing:* To be confirmed after PIN verification and order review.%0A` +
    (orderRecord.deliveryOtp ? `🔐 *Doorstep OTP:* ${orderRecord.deliveryOtp}%0A` : '') +
    `%0APlease confirm my order and send dispatch tracking!`;

  // Universal WhatsApp Link (works reliably across Android, iOS, and PC browsers)
  const waUrl = `https://api.whatsapp.com/send?phone=919622605714&text=${waReceiptText}`;

  modal.innerHTML = `
    <div style="background:white; border-radius:18px; max-width:480px; width:100%; overflow:hidden; box-shadow:0 20px 40px rgba(0,0,0,0.2); animation:popIn 0.3s cubic-bezier(0.16, 1, 0.3, 1); box-sizing:border-box;">
      <div style="background:${isCod ? 'linear-gradient(135deg, #16a34a, #15803d)' : 'linear-gradient(135deg, #2563eb, #1d4ed8)'}; color:white; padding:22px 20px; text-align:center;">
        <div style="width:54px; height:54px; background:rgba(255,255,255,0.2); border-radius:50%; display:flex; align-items:center; justify-content:center; margin:0 auto 10px; font-size:26px;">
          ${isCod ? '📦' : '🎉'}
        </div>
        <h3 style="margin:0; font-size:19px; font-weight:800;">${isCod ? 'Order Confirmed (Cash on Delivery)!' : 'Payment Verified & Order Confirmed!'}</h3>
        <p style="margin:4px 0 0; font-size:12.5px; opacity:0.9;">Order ID: <strong>${safeEscape(orderRecord.orderId)}</strong></p>
      </div>

      <div style="padding:18px 20px;">
        <!-- Delivery info strip -->
        <div style="background:#f0fdf4; border:1px solid #86efac; border-radius:10px; padding:12px; margin-bottom:14px; display:flex; align-items:center; gap:10px;">
          <div style="font-size:24px; color:#16a34a;"><i class="fa-solid fa-truck-fast"></i></div>
          <div>
            <div style="font-size:13px; font-weight:800; color:#166534;">Delivery timing is confirmed after order review.</div>
            <div style="font-size:11.5px; color:#15803d;">The applicable delivery charge is shown in your order total.</div>
          </div>
        </div>

        <div style="font-size:12.5px; color:#475569; line-height:1.6; margin-bottom:14px; background:#f8fafc; padding:12px; border-radius:8px; border:1px solid #e2e8f0;">
          <div><strong>Student:</strong> ${safeEscape(orderRecord.name)} (${safeEscape(orderRecord.phone)})</div>
          <div><strong>Product:</strong> ${safeEscape(orderRecord.product)}</div>
          <div><strong>Amount:</strong> ₹${orderRecord.amount} (${isCod ? 'Pay at Doorstep' : 'Prepaid Online'})</div>
          <div style="margin-top:4px; font-size:11.5px; color:#64748b;"><i class="fa-solid fa-location-dot"></i> ${safeEscape(orderRecord.address)}</div>
        </div>

        ${orderRecord.deliveryOtp ? `
          <div style="background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 2px dashed #2563eb; border-radius: 12px; padding: 12px 14px; margin-bottom: 14px; text-align: center;">
            <div style="font-size: 11px; font-weight: 800; color: #1e40af; text-transform: uppercase; letter-spacing: 1px;">🔐 Doorstep Delivery Verification OTP</div>
            <div style="font-size: 26px; font-weight: 900; letter-spacing: 6px; color: #1d4ed8; font-family: monospace; margin: 4px 0;">${orderRecord.deliveryOtp}</div>
            <div style="font-size: 11px; color: #475569; font-weight: 600;">Share this 4-digit code with the delivery executive only when you receive your parcel.</div>
          </div>
        ` : ''}

        <!-- High-Reliability WhatsApp Direct Launch Button -->
        <a href="${waUrl}" target="_blank" rel="noopener" style="display:flex; align-items:center; justify-content:center; gap:10px; background:#25D366; color:white; text-decoration:none; padding:14px 16px; border-radius:12px; font-weight:900; font-size:15px; box-shadow:0 6px 20px rgba(37,211,102,0.4); margin-bottom:12px; cursor:pointer;">
          <i class="fa-brands fa-whatsapp" style="font-size:22px;"></i> Open WhatsApp &amp; Send Order Slip
        </a>

        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button type="button" onclick="printOrderReceipt('${orderRecord.orderId}'); closeOrderConfirmationModal();" style="flex:1; min-width:130px; background:#f8fafc; color:#111827; border:1px solid #d1d5db; padding:11px 12px; border-radius:8px; font-size:13px; font-weight:700; cursor:pointer;">
            <i class="fa-solid fa-receipt"></i> View Invoice
          </button>
          <button type="button" onclick="closeOrderConfirmationModal(); if(document.documentElement.classList.contains('checkout-page-active')) window.location.href='store.html';" style="flex:1; min-width:150px; background:#008060; color:white; border:none; padding:11px 12px; border-radius:8px; font-size:13px; font-weight:700; cursor:pointer;">
            Continue Shopping
          </button>
        </div>
      </div>
    </div>
  `;

  modal.style.display = 'flex';
}

function closeOrderConfirmationModal() {
  const modal = document.getElementById('orderSuccessModal');
  if (modal) modal.style.display = 'none';
}

// --- INITIALIZATION & BFCACHE HANDLERS ---
function initShop() {
  if (window._jkStoreBootstrapped) {
    updateNavBadges();
    renderCartDrawer();
    if (document.getElementById('cartItemsList')) renderCartPage();
    return;
  }
  window._jkStoreBootstrapped = true;

  updateNavBadges();
  updateAuthUI();
  syncHeartIcons();
  injectStoreDeliveryBadges();

  if (document.getElementById('cartItemsList')) {
    renderCartPage();
  }

  if (document.getElementById('wishlistGrid')) {
    renderWishlistPage();
  }

  if (document.getElementById('ordersListContainer')) {
    if (typeof renderAccountOrders === 'function') { renderAccountOrders(); }
  }

  if (typeof updateOwnerUIProtection === 'function') {
    updateOwnerUIProtection();
  } else {
    const ownerActionBar = document.getElementById('ownerStoreActionBar');
    if (ownerActionBar) {
      ownerActionBar.style.display = (typeof isStrictStoreOwner === 'function' && isStrictStoreOwner(getCurrentUser())) ? 'flex' : 'none';
    }
  }

  applyCustomPricesToStorefront();

  if (typeof renderDynamicStoreProducts === 'function') {
    renderDynamicStoreProducts();
  }

  // Silently pre-decode only top 6 visible eager product photos to avoid main-thread CPU spikes
  const eagerImgs = Array.from(document.querySelectorAll('.product-grid img[loading="eager"]')).slice(0, 6);
  eagerImgs.forEach(img => {
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
  });

  if (typeof syncCustomProductsWithSheet === 'function') {
    const scheduleBackgroundSync = () => {
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(() => syncCustomProductsWithSheet(), { timeout: 6000 });
      } else {
        syncCustomProductsWithSheet();
      }
    };
    setTimeout(scheduleBackgroundSync, 4000);
  }

  if (typeof initRealtimeCatalogSync === 'function') {
    initRealtimeCatalogSync();
  }

  renderCartDrawer();
  initializeProductPageFromRoute();
  initializeCheckoutPageFromRoute();
  if (!window._jkCartDrawerEscapeBound) {
    window._jkCartDrawerEscapeBound = true;
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') closeCartDrawer();
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initShop);
} else {
  initShop();
}

window.addEventListener('pageshow', function(event) {
  if (!event.persisted) return;
  updateNavBadges();
  renderCartDrawer();
  if (document.getElementById('cartItemsList')) renderCartPage();
});

window.addEventListener('storage', function(e) {
  if (!e.key || ['jk_cart', 'cart', 'jk_wishlist', 'wishlist', 'jk_orders', 'jk_study_user'].includes(e.key)) {
    updateNavBadges();
    syncHeartIcons();
    renderCartDrawer();
    if (e.key === 'jk_study_user') {
      updateAuthUI();
      updateOwnerUIProtection();
    }
    if (document.getElementById('cartItemsList')) renderCartPage();
    if (document.getElementById('wishlistGrid')) renderWishlistPage();
    if (document.getElementById('ordersListContainer') && typeof renderAccountOrders === 'function') renderAccountOrders();
    if (document.getElementById('sidebarProfileCard') && typeof renderAccountDashboard === 'function') renderAccountDashboard();
    return;
  }

  if (['jk_custom_prices', 'jk_custom_mrps', 'jk_uploaded_catalog', 'jk_custom_products'].includes(e.key)) {
    if (e.key === 'jk_custom_prices' || e.key === 'jk_custom_mrps') applyCustomPricesToStorefront();
    if (e.key === 'jk_uploaded_catalog' || e.key === 'jk_custom_products') renderDynamicStoreProducts();
  }
});


// =========================================================
// PHONE NUMBER + OTP AUTHENTICATION CONTROLLER (FIREBASE)
// =========================================================

function injectPhoneAuthModal() {
  if (document.getElementById('phoneAuthModal')) return;

  const modalHtml = `
  <div id="phoneAuthModal" class="phone-auth-modal">
    <div class="phone-auth-card">
      <div class="phone-auth-header">
        <h3 style="margin: 0; font-size: 17px; font-weight: 800; color: #1e293b; display: flex; align-items: center; gap: 8px;">
          <i class="fa-solid fa-mobile-screen" style="color: #2563eb;"></i> Student Sign In
        </h3>
        <button onclick="closePhoneAuthModal()" style="background: none; border: none; font-size: 24px; color: #64748b; cursor: pointer; line-height: 1;">&times;</button>
      </div>

      <div class="phone-auth-body">
        <!-- STEP 1: Enter Phone Number or Google -->
        <div id="phoneStep1">
          <!-- 1-Click Google Sign In (Primary Free Option) -->
          <button type="button" onclick="handleGooglePopupAuth()" style="width: 100%; background: #ffffff; border: 2px solid #cbd5e1; padding: 12px; border-radius: 10px; font-weight: 700; font-size: 14.5px; color: #1e293b; display: flex; align-items: center; justify-content: center; gap: 10px; cursor: pointer; box-shadow: 0 2px 6px rgba(0,0,0,0.06); transition: all 0.2s;">
            <svg style="width: 20px; height: 20px;" viewBox="0 0 48 48">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
            </svg>
            <span>1-Click Sign in with Google </span>
          </button>

          <div style="text-align: center; margin: 16px 0; display: flex; align-items: center; gap: 10px;">
            <span style="flex: 1; height: 1px; background: #e2e8f0;"></span>
            <span style="font-size: 11px; color: #94a3b8; font-weight: 700; text-transform: uppercase;">OR VIA MOBILE SMS OTP</span>
            <span style="flex: 1; height: 1px; background: #e2e8f0;"></span>
          </div>

          <p style="font-size: 13px; color: #64748b; margin: 0 0 12px; line-height: 1.4;">
            Enter your 10-digit mobile number to receive a verification SMS OTP.
          </p>

          <div style="margin-bottom: 14px;">
            <label style="display: block; font-size: 13px; font-weight: 700; color: #334155; margin-bottom: 6px;">Mobile Number</label>
            <div style="display: flex; gap: 8px;">
              <span style="background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; font-weight: 800; color: #334155; font-size: 14px; display: flex; align-items: center; gap: 6px;">
                🇮🇳 +91
              </span>
              <input type="tel" id="authPhoneNumber" class="form-input" placeholder="10-digit number" maxlength="10" pattern="[6789][0-9]{9}" style="font-size: 15px; font-weight: 700; letter-spacing: 0.5px; flex: 1; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px;">
            </div>
            <p id="phoneErrorMsg" style="color: #ef4444; font-size: 12px; font-weight: 600; margin: 6px 0 0; display: none; line-height: 1.4;"></p>
          </div>

          <div id="recaptcha-container" style="margin-bottom: 12px;"></div>

          <button type="button" id="sendOtpBtn" onclick="handleSendOTP()" style="width: 100%; background: #2563eb; color: white; border: none; padding: 12px; border-radius: 8px; font-size: 15px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 4px 12px rgba(37,99,235,0.25);">
            Send OTP Code ➔
          </button>
        </div>

        <!-- STEP 2: Enter OTP -->
        <div id="phoneStep2" style="display: none;">
          <p style="font-size: 13.5px; color: #475569; margin: 0 0 14px; line-height: 1.5;">
            We sent a 6-digit OTP to <strong id="displayTargetPhone">+91 ...</strong>
            <button onclick="backToPhoneStep1()" style="background: none; border: none; color: #2563eb; font-size: 12px; font-weight: 700; cursor: pointer; text-decoration: underline; margin-left: 6px;">Change</button>
          </p>

          <div style="margin-bottom: 14px;">
            <label style="display: block; font-size: 13px; font-weight: 700; color: #334155; margin-bottom: 6px;">Enter 6-Digit OTP</label>
            <input type="text" id="authOtpCode" class="form-input" placeholder="• • • • • •" maxlength="6" style="font-size: 22px; font-weight: 800; letter-spacing: 6px; text-align: center; width: 100%; padding: 10px; border: 2px solid #2563eb; border-radius: 8px; box-sizing: border-box;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 6px;">
              <p id="otpErrorMsg" style="color: #ef4444; font-size: 12px; font-weight: 600; margin: 0; display: none;"></p>
              <a href="#" onclick="resendOTP(event)" id="resendOtpBtn" style="color: #2563eb; font-size: 12px; font-weight: 700; text-decoration: none; margin-left: auto;">Resend OTP</a>
            </div>
          </div>

          <div style="margin-bottom: 16px;">
            <label style="display: block; font-size: 13px; font-weight: 700; color: #334155; margin-bottom: 6px;">Your Full Name (Optional)</label>
            <input type="text" id="authStudentName" class="form-input" placeholder="e.g. Student Name" style="width: 100%; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px; box-sizing: border-box;">
          </div>

          <button type="button" id="verifyOtpBtn" onclick="handleVerifyOTP()" style="width: 100%; background: #10b981; color: white; border: none; padding: 12px; border-radius: 8px; font-size: 15px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 4px 12px rgba(16,185,129,0.25);">
            Verify OTP &amp; Login ➔
          </button>
        </div>
      </div>
    </div>
  </div>
  `;

  const div = document.createElement('div');
  div.innerHTML = modalHtml;
  document.body.appendChild(div.firstElementChild);

  // Add styles
  const style = document.createElement('style');
  style.innerHTML = `
    .phone-auth-modal { display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(15, 23, 42, 0.7); z-index: 100000; align-items: center; justify-content: center; backdrop-filter: blur(4px); }
    .phone-auth-modal.active { display: flex; }
    .phone-auth-card { background: white; border-radius: 16px; width: 92%; max-width: 400px; overflow: hidden; box-shadow: 0 20px 40px rgba(0,0,0,0.25); }
    .phone-auth-header { background: #f8fafc; padding: 16px 20px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: center; }
    .phone-auth-body { padding: 20px; }
  `;
  document.head.appendChild(style);
}

function openPhoneAuthModal() {
  injectPhoneAuthModal();
  document.getElementById('phoneStep1').style.display = 'block';
  document.getElementById('phoneStep2').style.display = 'none';
  document.getElementById('phoneErrorMsg').style.display = 'none';
  document.getElementById('phoneAuthModal').classList.add('active');
}

function closePhoneAuthModal() {
  const modal = document.getElementById('phoneAuthModal');
  if (modal) modal.classList.remove('active');
}

function backToPhoneStep1() {
  document.getElementById('phoneStep2').style.display = 'none';
  document.getElementById('phoneStep1').style.display = 'block';
}

let activePhoneConfirmation = null;

function handleSendOTP() {
  const phoneInput = document.getElementById('authPhoneNumber');
  const errorMsg = document.getElementById('phoneErrorMsg');
  const btn = document.getElementById('sendOtpBtn');
  const phone = phoneInput.value.trim();

  if (!/^[6789][0-9]{9}$/.test(phone)) {
    errorMsg.innerText = "Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.";
    errorMsg.style.display = 'block';
    return;
  }
  errorMsg.style.display = 'none';

  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending SMS OTP...';
  btn.disabled = true;

  const fullPhoneNumber = '+91' + phone;
  const scriptEndpoint = SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbw2onZMdMGJ2Z3Hzgr35yZUo-fl1UYNU5X-a9RS5EeXwKg86xBc0u6Tm3bk4fsOXd5rPA/exec';

  // 1. Try Fast2SMS via Apps Script backend
  fetch(`${scriptEndpoint}?action=send_otp&phone=${encodeURIComponent(phone)}&t=${Date.now()}`)
    .then(r => r.json())
    .then(data => {
      if (data.status === 'success') {
        activePhoneConfirmation = { fast2sms: true, phone: phone };
        btn.innerHTML = 'Send OTP Code ➔';
        btn.disabled = false;

        document.getElementById('displayTargetPhone').innerText = fullPhoneNumber;
        document.getElementById('phoneStep1').style.display = 'none';
        document.getElementById('phoneStep2').style.display = 'block';
        const otpInput = document.getElementById('authOtpCode');
        if (otpInput) {
          otpInput.value = '';
          otpInput.placeholder = '• • • • • •';
          otpInput.focus();
        }
        const msgEl = document.getElementById('otpErrorMsg');
        if (msgEl) {
          msgEl.style.display = 'none';
          msgEl.innerText = '';
        }
        showToast("📱 Real SMS OTP sent to your phone!");
      } else if (data.status === 'fast2sms_pending') {
        btn.innerHTML = 'Send OTP Code ➔';
        btn.disabled = false;
        errorMsg.innerHTML = `⚠️ SMS service is temporarily unavailable. Please click <strong>"1-Click Sign in with Google"</strong> above for instant free login!`;
        errorMsg.style.display = 'block';
      } else {
        throw new Error(data.message || 'Fast2SMS error');
      }
    })
    .catch(err => {
      // 2. Fallback to Firebase Phone Auth if Apps Script fails
      if (typeof firebase !== 'undefined' && firebase.auth) {
        if (window.recaptchaVerifier) {
          try { window.recaptchaVerifier.clear(); } catch(e) {}
          window.recaptchaVerifier = null;
        }
        const rcContainer = document.getElementById('recaptcha-container');
        if (rcContainer) rcContainer.innerHTML = '';

        try {
          window.recaptchaVerifier = new firebase.auth.RecaptchaVerifier('recaptcha-container', {
            'size': 'invisible',
            'callback': () => {},
            'expired-callback': () => {
              btn.innerHTML = 'Send OTP Code ➔';
              btn.disabled = false;
            }
          });

          firebase.auth().signInWithPhoneNumber(fullPhoneNumber, window.recaptchaVerifier)
            .then((confirmationResult) => {
              activePhoneConfirmation = confirmationResult;
              btn.innerHTML = 'Send OTP Code ➔';
              btn.disabled = false;

              document.getElementById('displayTargetPhone').innerText = fullPhoneNumber;
              document.getElementById('phoneStep1').style.display = 'none';
              document.getElementById('phoneStep2').style.display = 'block';
              const otpInput = document.getElementById('authOtpCode');
              if (otpInput) {
                otpInput.value = '';
                otpInput.placeholder = '• • • • • •';
                otpInput.focus();
              }
            })
            .catch((fbError) => {
              btn.innerHTML = 'Send OTP Code ➔';
              btn.disabled = false;
              errorMsg.innerHTML = `⚠️ SMS is temporarily paused. Please use <strong>"1-Click Sign in with Google"</strong> above to log in instantly!`;
              errorMsg.style.display = 'block';
            });
        } catch(e) {
          btn.innerHTML = 'Send OTP Code ➔';
          btn.disabled = false;
          errorMsg.innerHTML = `⚠️ SMS is temporarily paused. Please use <strong>"1-Click Sign in with Google"</strong> above to log in instantly!`;
          errorMsg.style.display = 'block';
        }
      } else {
        btn.innerHTML = 'Send OTP Code ➔';
        btn.disabled = false;
        errorMsg.innerHTML = `⚠️ SMS is temporarily paused. Please use <strong>"1-Click Sign in with Google"</strong> above to log in instantly!`;
        errorMsg.style.display = 'block';
      }
    });
}

function handleVerifyOTP() {
  const otpInput = document.getElementById('authOtpCode');
  const nameInput = document.getElementById('authStudentName');
  const errorMsg = document.getElementById('otpErrorMsg');
  const btn = document.getElementById('verifyOtpBtn');
  const code = otpInput.value.trim();

  if (code.length < 4) {
    errorMsg.innerText = "Please enter the valid OTP code received on your phone.";
    errorMsg.style.display = 'block';
    return;
  }
  errorMsg.style.display = 'none';

  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Verifying...';
  btn.disabled = true;

  const phone = document.getElementById('authPhoneNumber').value.trim();
  const isOwner = (phone === '9622605714' || STORE_OWNER_PHONES.some(p => p.slice(-10) === phone));
  const studentName = isOwner ? 'Sahil Zahoor (Owner)' : (nameInput.value.trim() || ('Student ' + phone.slice(-4)));
  const scriptEndpoint = SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbw2onZMdMGJ2Z3Hzgr35yZUo-fl1UYNU5X-a9RS5EeXwKg86xBc0u6Tm3bk4fsOXd5rPA/exec';

  // Fast2SMS verification via backend
  if (activePhoneConfirmation && activePhoneConfirmation.fast2sms) {
    fetch(`${scriptEndpoint}?action=verify_otp&phone=${encodeURIComponent(phone)}&otp=${encodeURIComponent(code)}&t=${Date.now()}`)
      .then(r => r.json())
      .then(data => {
        if (data.status === 'success' && data.verified) {
          const user = {
            displayName: studentName,
            phoneNumber: '+91' + phone,
            email: isOwner ? 'sahilsspace20@gmail.com' : (phone + '@student.jkstudyhub.online'),
            uid: 'fast2sms_' + phone,
            photoURL: 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png'
          };
          if (isOwner) {
            sessionStorage.setItem('jk_admin_unlocked', 'true');
          }
          finishPhoneLogin(user);
        } else {
          btn.innerHTML = 'Verify OTP & Login ➔';
          btn.disabled = false;
          errorMsg.innerText = data.message || "❌ Incorrect OTP code. Please enter the valid code received on your phone.";
          errorMsg.style.display = 'block';
        }
      })
      .catch(err => {
        btn.innerHTML = 'Verify OTP & Login ➔';
        btn.disabled = false;
        errorMsg.innerText = "❌ Verification service error. Please try again.";
        errorMsg.style.display = 'block';
      });
    return;
  }

  // Firebase fallback verification
  if (activePhoneConfirmation && typeof activePhoneConfirmation.confirm === 'function') {
    activePhoneConfirmation.confirm(code)
      .then((result) => {
        const user = {
          displayName: studentName,
          phoneNumber: '+91' + phone,
          email: isOwner ? 'sahilsspace20@gmail.com' : ((result.user && result.user.email) ? result.user.email : (phone + '@student.jkstudyhub.online')),
          uid: result.user ? result.user.uid : ('phone_' + phone),
          photoURL: 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png'
        };
        if (isOwner) {
          sessionStorage.setItem('jk_admin_unlocked', 'true');
        }
        finishPhoneLogin(user);
      })
      .catch((error) => {
        btn.innerHTML = 'Verify OTP & Login ➔';
        btn.disabled = false;
        errorMsg.innerText = "❌ Incorrect OTP code. Please check your SMS and enter the exact 6-digit code received on your phone.";
        errorMsg.style.display = 'block';
      });
    return;
  }

  btn.innerHTML = 'Verify OTP & Login ➔';
  btn.disabled = false;
  errorMsg.innerText = "❌ Session expired or invalid. Please click 'Change' and request a fresh OTP code.";
  errorMsg.style.display = 'block';
}

function finishPhoneLogin(user) {
  setCurrentUser(user);
  closePhoneAuthModal();
  showToast(`🎉 Logged in as ${user.displayName}!`);
  
  // Also pre-fill checkout if form is open
  const orderName = document.getElementById('orderName');
  if (orderName && !orderName.value) orderName.value = user.displayName;
  const orderPhone = document.getElementById('orderPhone');
  if (orderPhone && !orderPhone.value) orderPhone.value = user.phoneNumber.replace('+91', '');

  if (typeof syncOrdersWithGoogleSheet === 'function') {
    syncOrdersWithGoogleSheet();
  }
  if (typeof renderAccountOrders === 'function') {
    renderAccountOrders();
  }
}

function handleGooglePopupAuth() {
  closePhoneAuthModal();
  if (typeof firebase !== 'undefined' && firebase.auth) {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    firebase.auth().signInWithPopup(provider).then(res => {
      const email = (res.user.email || '').trim().toLowerCase();
      const isOwner = isStrictStoreOwner({ email: email });
      const user = {
        displayName: res.user.displayName || (isOwner ? 'Sahil' : 'Student'),
        email: res.user.email,
        phoneNumber: res.user.phoneNumber || (isOwner ? '+919622605714' : ''),
        photoURL: res.user.photoURL,
        uid: res.user.uid,
        isOwner: isOwner
      };
      if (!isOwner) {
        try {
          localStorage.removeItem('jk_admin_unlocked');
          sessionStorage.removeItem('jk_admin_unlocked');
        } catch(e) {}
      }
      setCurrentUser(user);
      const firstName = (user.displayName || (isOwner ? 'Sahil' : 'Student')).split(' ')[0];
      showToast(isOwner ? `👑 Welcome back, Owner ${firstName}!` : `Welcome, ${firstName}!`);
      if (typeof syncOrdersWithGoogleSheet === 'function') {
        syncOrdersWithGoogleSheet();
      }
      if (typeof renderAccountDashboard === 'function') {
        renderAccountDashboard();
      }
      if (typeof renderAccountOrders === 'function') {
        renderAccountOrders();
      }
    }).catch(err => {
      console.warn("Google popup error:", err);
      if (err && err.code === 'auth/popup-blocked') {
        firebase.auth().signInWithRedirect(provider).catch(e => {
          showToast("❌ Google popup was blocked. Please allow popups or use phone OTP.");
        });
      } else if (err && err.code !== 'auth/popup-closed-by-user') {
        showToast("❌ " + (err.message || "Google login failed."));
      }
    });
  } else {
    showToast("⚠️ Authentication service is loading. Please try again.");
  }
}

// Auto-sync Firebase persistent authentication on page refresh/hard reload
function syncFirebaseAuthOnPageLoad() {
  if (typeof firebase === 'undefined' || !firebase.auth) return;
  try {
    firebase.auth().onAuthStateChanged(fbUser => {
      if (fbUser) {
        const email = (fbUser.email || '').trim().toLowerCase();
        const isOwner = isStrictStoreOwner({ email: email });
        const current = getCurrentUser();
        if (!current || (current.email && current.email.toLowerCase() !== email)) {
          const user = {
            displayName: fbUser.displayName || (isOwner ? 'Sahil' : 'Student'),
            email: fbUser.email,
            phoneNumber: fbUser.phoneNumber || (isOwner ? '+919622605714' : ''),
            photoURL: fbUser.photoURL || '',
            uid: fbUser.uid,
            isOwner: isOwner
          };
          if (!isOwner) {
            try {
              localStorage.removeItem('jk_admin_unlocked');
              sessionStorage.removeItem('jk_admin_unlocked');
            } catch(e) {}
          }
          setCurrentUser(user);
          if (typeof syncOrdersWithGoogleSheet === 'function') syncOrdersWithGoogleSheet();
          if (typeof renderAccountDashboard === 'function') renderAccountDashboard();
          if (typeof renderAccountOrders === 'function') renderAccountOrders();
        }
      }
    });
  } catch(e) {}
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', syncFirebaseAuthOnPageLoad, { once: true });
} else {
  syncFirebaseAuthOnPageLoad();
}

// --- PWA INSTALLATION CONTROLLER ---
const JK_PWA_INSTALLED_KEY = 'jk_pwa_installed_v1';

function isPwaAlreadyInstalled() {
  try {
    if (window.navigator.standalone === true) return true;
    if (window.matchMedia && (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches
    )) return true;
    if (localStorage.getItem(JK_PWA_INSTALLED_KEY) === '1') return true;
  } catch (e) {}
  return false;
}

function syncInstallAppButtonsVisibility() {
  const installed = isPwaAlreadyInstalled();
  document.querySelectorAll('.jk-welcome-install-wrap').forEach(w => {
    w.style.display = installed ? 'none' : 'inline-flex';
  });
  document.querySelectorAll('.jk-welcome-install-btn').forEach(b => {
    b.style.display = installed ? 'none' : 'inline-flex';
  });
  if (installed) {
    document.querySelectorAll('.install-app-btn').forEach(b => {
      b.style.display = 'none';
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', syncInstallAppButtonsVisibility, { once: true });
} else {
  syncInstallAppButtonsVisibility();
}

if (navigator.getInstalledRelatedApps) {
  navigator.getInstalledRelatedApps().then((apps) => {
    if (Array.isArray(apps) && apps.length > 0) {
      try { localStorage.setItem(JK_PWA_INSTALLED_KEY, '1'); } catch (e) {}
      syncInstallAppButtonsVisibility();
    }
  }).catch(() => {});
}

let deferredPWA = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPWA = e;
  try { localStorage.removeItem(JK_PWA_INSTALLED_KEY); } catch (err) {}
  document.querySelectorAll('.install-app-btn, .jk-welcome-install-btn, .jk-welcome-install-wrap').forEach(b => b.style.display = 'inline-flex');
});

window.addEventListener('appinstalled', () => {
  deferredPWA = null;
  try { localStorage.setItem(JK_PWA_INSTALLED_KEY, '1'); } catch (e) {}
  syncInstallAppButtonsVisibility();
});

window.installApp = function() {
  if (deferredPWA) {
    deferredPWA.prompt();
    deferredPWA.userChoice.then((choice) => {
      deferredPWA = null;
      if (choice && choice.outcome === 'accepted') {
        try { localStorage.setItem(JK_PWA_INSTALLED_KEY, '1'); } catch (e) {}
        syncInstallAppButtonsVisibility();
      }
    });
  } else {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    if (isIOS) {
      alert("📱 How to Install on iPhone:\n\n1. Tap the Share button (square with arrow ↑) at the bottom of Safari.\n2. Scroll down and tap 'Add to Home Screen' (+).\n3. Tap 'Add' in the top right.\n\nJK Study Hub will be added right to your home screen like a real app!");
    } else {
      alert("📲 How to Install JK Study Hub App:\n\n• Android (Chrome): Tap the 3 dots (⋮) in the top right and tap 'Install app' or 'Add to Home screen'.\n\n• Laptop/Mac (Chrome): Look at the right side of the address bar at the top and click the Install icon (computer with down arrow)!");
    }
  }
};

// ==========================================
// ACCOUNT DASHBOARD FUNCTIONS (ZAPVI STYLE)
// ==========================================

function renderAccountDashboard() {
  const user = getCurrentUser();
  const profileCard = document.getElementById('sidebarProfileCard');
  if (!profileCard) return;

  const isOwner = (typeof isStrictStoreOwner === 'function' && isStrictStoreOwner(user));
  if (typeof updateOwnerUIProtection === 'function') {
    updateOwnerUIProtection();
  }

  if (user) {
    const initial = (firstName || 'S').charAt(0).toUpperCase();
    profileCard.innerHTML = `
      <div style="display: flex; align-items: center; gap: 14px; margin-bottom: 14px;">
        <div class="zapvi-avatar-circle">${initial}</div>
        <div class="zapvi-profile-meta">
          <h3>${user.displayName || 'JK Student'}</h3>
          <p><i class="fa-solid fa-mobile-screen"></i> +91 ${phone || (user.email ? user.email.split('@')[0] : '9622605714')}</p>
        </div>
      </div>
      <button class="yellow-btn" style="background: #f87171; color: white; padding: 8px 18px; border-radius: 20px;" onclick="handleStoreSignOut()">Sign Out</button>
    `;
    
    // Auto-render current active tab if logged in
    const activeMenu = document.querySelector('.account-menu a.active');
    if (activeMenu) {
      const tabId = activeMenu.id.replace('menu-', '');
      if (tabId === 'orders') renderAccountOrders();
      if (tabId === 'manage-products') {
        if (isOwner && typeof renderOwnerProductList === 'function') {
          renderOwnerProductList();
        } else if (typeof switchTab === 'function') {
          switchTab('orders');
        }
      }
      if (tabId === 'wishlist') renderAccountWishlist();
      if (tabId === 'addresses') renderAddresses();
      if (tabId === 'details') renderAccountDetails();
    }
  } else {
    // If guest tries to stay on manage-products tab, bounce to orders
    const activeMenu = document.querySelector('.account-menu a.active');
    if (activeMenu && activeMenu.id === 'menu-manage-products') {
      if (typeof switchTab === 'function') switchTab('orders');
    }

    profileCard.innerHTML = `
      <h3>Login with OTP</h3>
      <p>See your orders and saved addresses on any device.</p>
      <button class="yellow-btn" onclick="openPhoneAuthModal()">Login / Sign up</button>
    `;
    // Empty states are already in HTML, but we need to reset them if user logs out
    const ordersContainer = document.getElementById('ordersListContainer');
    if (ordersContainer) {
      const allOrders = getOrders();
      const candidatePhones = getUserCandidatePhones(null);
      const hasGuestOrders = allOrders.some(o => {
        const oPhone = String(o.phone || '').replace(/\D/g, '').slice(-10);
        return candidatePhones.includes(oPhone) && !STRICT_STORE_OWNER_PHONES.includes(oPhone);
      });
      if (hasGuestOrders) {
        renderAccountOrders();
      } else {
        ordersContainer.innerHTML = `
          <div class="empty-state">
            <div class="icon-container"><img src="https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/Smilies/Pensive%20Face.png" style="width:100%; "></div>
            <h3>See your orders</h3>
            <p>Login with your mobile number to see all your orders.</p>
            <button class="yellow-btn" style="width:auto; padding: 10px 30px;" onclick="openPhoneAuthModal()">Login with OTP</button>
          </div>
        `;
      }
    }
    const addContainer = document.getElementById('addressesListContainer');
    if(addContainer) {
      addContainer.innerHTML = `
        <div class="empty-state">
          <div class="icon-container"><img src="https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/Travel%20and%20places/House.png" style="width:80%; "></div>
          <h3>See your saved addresses</h3>
          <p>Login with your mobile number to see your saved addresses, or add one here.</p>
          <button class="yellow-btn" style="width:auto; padding: 10px 30px;" onclick="openPhoneAuthModal()">Login with OTP</button>
        </div>
      `;
    }
    const detContainer = document.getElementById('accountDetailsContainer');
    if(detContainer) {
      detContainer.innerHTML = `
        <div class="empty-state">
          <div class="icon-container"><img src="https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/Smilies/Face%20with%20Monocle.png" style="width:90%; "></div>
          <h3>Manage your account</h3>
          <p>Login to update your profile details.</p>
          <button class="yellow-btn" style="width:auto; padding: 10px 30px;" onclick="openPhoneAuthModal()">Login / Sign up</button>
        </div>
      `;
    }
  }
}

function handleOrderSearch(query) {
  currentOrderSearchQuery = (query || '').toLowerCase().trim();
  renderAccountOrders();
}

function renderAccountOrders() {
  const container = document.getElementById('ordersListContainer');
  if (!container) return;

  const user = getCurrentUser();
  const allOrders = getOrders();
  const isOwner = (typeof isStrictStoreOwner === 'function' && isStrictStoreOwner(user));
  
  // Decide which orders to work with
  let userOrders = [];
  if (isOwner) {
    const uEmail = String(user.email || '').trim().toLowerCase();
    const uPhone = String(user.phoneNumber || user.phone || '').replace(/\D/g, '').slice(-10);
    userOrders = allOrders.filter(o => {
      const oEmail = String(o.userEmail || o.email || '').trim().toLowerCase();
      const oPhone = String(o.phone || '').replace(/\D/g, '').slice(-10);
      return (uEmail && oEmail && oEmail === uEmail) || (uPhone && oPhone && oPhone === uPhone) || oPhone === '6006730787';
    });
    if (userOrders.length === 0) {
      userOrders = allOrders;
    }
  } else if (user) {
    const candidatePhones = getUserCandidatePhones(user);
    const uEmail = String(user.email || '').trim().toLowerCase();
    userOrders = allOrders.filter(o => {
      const oEmail = String(o.userEmail || o.email || '').trim().toLowerCase();
      if (uEmail && oEmail && oEmail === uEmail) return true;
      const oPhone = String(o.phone || '').replace(/\D/g, '').slice(-10);
      if (candidatePhones.includes(oPhone) && !STRICT_STORE_OWNER_PHONES.includes(oPhone)) {
        return true;
      }
      return false;
    });

    // If still empty but there are non-owner orders placed on this device:
    if (userOrders.length === 0 && allOrders.length > 0) {
      const nonOwner = allOrders.filter(o => !STRICT_STORE_OWNER_PHONES.includes(String(o.phone || '').replace(/\D/g, '').slice(-10)));
      if (candidatePhones.length === 0 && nonOwner.length > 0) {
        userOrders = nonOwner;
      }
    }
  } else {
    // Guest user (not logged in)
    const candidatePhones = getUserCandidatePhones(null);
    if (candidatePhones.length > 0) {
      userOrders = allOrders.filter(o => {
        const oPhone = String(o.phone || '').replace(/\D/g, '').slice(-10);
        return candidatePhones.includes(oPhone) && !STRICT_STORE_OWNER_PHONES.includes(oPhone);
      });
    }
  }

  // If guest with no orders, show login state
  if (!user && userOrders.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="padding-top: 40px;">
        <div class="icon-container"><img src="https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/Smilies/Pensive%20Face.png" style="width:75px; margin: 0 auto 10px;"></div>
        <h3>See your orders</h3>
        <p>Login with your mobile number or Google account to view your orders across all devices.</p>
        <button class="yellow-btn" style="width:auto; padding: 10px 30px; margin-top: 10px;" onclick="openPhoneAuthModal()">Login / Sign up</button>
      </div>
    `;
    return;
  }

  // Calculate counts for Flipkart Filter Tabs
  const totalCount = userOrders.length;
  const inProgressCount = userOrders.filter(o => {
    const s = String(o.status || '').toLowerCase();
    return !s.includes('deliver') && !s.includes('complete') && !s.includes('cancel');
  }).length;
  const deliveredCount = userOrders.filter(o => {
    const s = String(o.status || '').toLowerCase();
    return s.includes('deliver') || s.includes('complete');
  }).length;
  const cancelledCount = userOrders.filter(o => {
    const s = String(o.status || '').toLowerCase();
    return s.includes('cancel');
  }).length;

  // Filter by status tab
  let filteredOrders = userOrders;
  if (currentOrderStatusFilter === 'in_progress') {
    filteredOrders = userOrders.filter(o => {
      const s = String(o.status || '').toLowerCase();
      return !s.includes('deliver') && !s.includes('complete') && !s.includes('cancel');
    });
  } else if (currentOrderStatusFilter === 'delivered') {
    filteredOrders = userOrders.filter(o => {
      const s = String(o.status || '').toLowerCase();
      return s.includes('deliver') || s.includes('complete');
    });
  } else if (currentOrderStatusFilter === 'cancelled') {
    filteredOrders = userOrders.filter(o => {
      const s = String(o.status || '').toLowerCase();
      return s.includes('cancel');
    });
  }

  // Filter by search query if user types in search bar
  if (currentOrderSearchQuery) {
    const q = currentOrderSearchQuery;
    filteredOrders = filteredOrders.filter(o => {
      const idMatch = String(o.orderId || '').toLowerCase().includes(q);
      const phoneMatch = String(o.phone || '').toLowerCase().includes(q);
      const nameMatch = String(o.name || '').toLowerCase().includes(q);
      const prodMatch = String(o.product || '').toLowerCase().includes(q);
      const txnMatch = String(o.txnId || '').toLowerCase().includes(q);
      const statusMatch = String(o.status || '').toLowerCase().includes(q);
      return idMatch || phoneMatch || nameMatch || prodMatch || txnMatch || statusMatch;
    });
  }

  // Flipkart Status Filter Tabs
  const filterTabsHtml = `
    <div class="fk-filter-tabs">
      <button type="button" class="fk-tab-btn ${currentOrderStatusFilter === 'all' ? 'active' : ''}" onclick="setOrderStatusFilter('all')">
        All (${totalCount})
      </button>
      <button type="button" class="fk-tab-btn ${currentOrderStatusFilter === 'in_progress' ? 'active' : ''}" onclick="setOrderStatusFilter('in_progress')">
        In Progress (${inProgressCount})
      </button>
      <button type="button" class="fk-tab-btn ${currentOrderStatusFilter === 'delivered' ? 'active' : ''}" onclick="setOrderStatusFilter('delivered')">
        Delivered (${deliveredCount})
      </button>
      <button type="button" class="fk-tab-btn ${currentOrderStatusFilter === 'cancelled' ? 'active' : ''}" onclick="setOrderStatusFilter('cancelled')">
        Cancelled (${cancelledCount})
      </button>
    </div>
  `;

  // Empty State if no orders match
  if (filteredOrders.length === 0) {
    let emptyMsg = '';
    if (currentOrderSearchQuery) {
      emptyMsg = `
        <div class="empty-state" style="padding-top: 30px;">
          <div class="icon-container"><img src="https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/Smilies/Face%20with%20Monocle.png" style="width:70px; margin: 0 auto 10px;"></div>
          <h3>No matching orders</h3>
          <p>No orders matched your search "<strong>${currentOrderSearchQuery}</strong>".</p>
          <button class="yellow-btn" style="width:auto; padding: 8px 24px; margin-top: 10px;" onclick="const el = document.getElementById('orderSearchInput'); if(el) el.value=''; handleOrderSearch('');">Clear Search</button>
        </div>
      `;
    } else if (currentOrderStatusFilter !== 'all') {
      emptyMsg = `
        <div class="empty-state" style="padding-top: 30px;">
          <div class="icon-container"><img src="https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/Smilies/Pensive%20Face.png" style="width:70px; margin: 0 auto 10px;"></div>
          <h3>No ${currentOrderStatusFilter.replace('_', ' ')} orders</h3>
          <p>You don't have any orders under this tab right now.</p>
          <button class="yellow-btn" style="width:auto; padding: 8px 24px; margin-top: 10px;" onclick="setOrderStatusFilter('all')">View All Orders</button>
        </div>
      `;
    } else {
      emptyMsg = `
        <div class="empty-state" style="padding-top: 40px;">
          <div class="icon-container"><img src="https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/Smilies/Pensive%20Face.png" style="width:75px; margin: 0 auto 10px;"></div>
          <h3>No orders placed yet</h3>
          <p>Looks like you haven't placed any orders yet. Discover our syllabus books, notes, and study supplies!</p>
          <a href="store.html" class="yellow-btn" style="width:auto; padding: 10px 30px;">Start Shopping</a>
        </div>
      `;
    }
    container.innerHTML = filterTabsHtml + emptyMsg;
    return;
  }

  // Reverse sort by timestamp
  filteredOrders.sort((a,b) => (b.timestamp || 0) - (a.timestamp || 0));

  let html = '';
  filteredOrders.forEach((o, index) => {
    const safeOrderId = o.orderId || ('ORD-' + index);
    const isCod = isCodOrder(o);
    const statusInfo = getOrderStatusInfo(o.status, o);
    const waMessage = encodeURIComponent(`Hi JK Study Hub, I need help tracking order ${safeOrderId} (${isCod ? 'Cash on Delivery' : 'prepaid'}) for ${o.product}. Current status shown: ${statusInfo.label}.`);

    let s1Class = 'completed';
    let s2Class = statusInfo.step >= 2 ? 'completed' : (statusInfo.step === 1 ? 'active' : '');
    let s3Class = statusInfo.step >= 3 ? 'completed' : (statusInfo.step === 2 ? 'active' : '');
    let s4Class = statusInfo.step >= 4 ? 'completed' : (statusInfo.step === 3 ? 'active' : '');

    let s1Desc = isCod ? 'Pay on Delivery' : 'Paid Online';
    let s2Desc = statusInfo.step >= 2 ? (o.status === 'Shipped' ? 'Shipped' : 'Packed at Hub') : 'Packed at Hub';
    let s3Desc = statusInfo.step >= 3 ? (o.status === 'On the Way' ? 'On the Way' : 'Local Delivery') : 'Local Delivery';
    let s4Desc = statusInfo.step >= 4 ? 'Delivered' : 'Expected Shortly';

    const matchedBook = (typeof BOOK_CATALOG_DATA !== 'undefined' ? BOOK_CATALOG_DATA : []).find(b => o.product && o.product.includes(b.name)) || (PRODUCT_CATALOG[o.product] ? { image: PRODUCT_CATALOG[o.product].image } : null);
    const orderImgSrc = (matchedBook && matchedBook.photos && matchedBook.photos[0]) ? matchedBook.photos[0] : ((matchedBook && matchedBook.image) ? matchedBook.image : (o.image || 'images/logo-app.png'));

    const isLocked = (o.status === 'Delivered' || o.status === 'Cancelled');
    const statusLower = String(o.status || '').toLowerCase();

    const zapviBadgeClass = statusLower.includes('cancel') ? 'cancelled' : (statusLower.includes('deliver') ? 'delivered' : 'in-progress');
    const zapviBadgeLabel = statusLower.includes('cancel') ? 'Cancelled' : (statusLower.includes('deliver') ? 'Delivered' : 'In Progress');
    const orderDateFormatted = o.date || 'Recent';

    html += `
      <div class="fk-order-card" style="border-radius: 18px; padding: 22px 24px; margin-bottom: 24px; border: 1.5px solid #e2e8f0;">
        
        <!-- Zapvi Breadcrumbs & Header (Media 1) -->
        <div class="zapvi-breadcrumbs">
          <a href="store.html">Home</a> <span>/</span> <span>My Orders</span> <span>/</span> <span style="color: #0f172a;">Order #${safeOrderId}</span>
        </div>
        <div class="zapvi-order-heading">Order #${safeOrderId}</div>
        <div class="zapvi-order-submeta">Placed ${orderDateFormatted} · ${isCod ? 'Cash on Delivery' : 'Paid Online'}</div>
        <span class="zapvi-status-badge ${zapviBadgeClass}">${zapviBadgeLabel}</span>

        <!-- Zapvi TRACKING Card (Media 1) -->
        <div class="zapvi-tracking-card" style="margin-top: 10px; margin-bottom: 20px; background: #fafafa; border: 1.5px solid #e2e8f0;">
          <div class="zapvi-tracking-title">TRACKING</div>
          <div class="zapvi-timeline">
            <div class="zapvi-timeline-node">
              <div class="zapvi-timeline-dot"><i class="fa-solid fa-check"></i></div>
              <div class="zapvi-timeline-label">Order confirmed</div>
              <div class="zapvi-timeline-date">${orderDateFormatted}</div>
            </div>
            <div class="zapvi-timeline-node">
              <div class="zapvi-timeline-dot" style="${statusInfo.step >= 2 ? '' : 'background: #cbd5e1;'}">
                ${statusInfo.step >= 2 ? '<i class="fa-solid fa-check"></i>' : ''}
              </div>
              <div class="zapvi-timeline-label" style="${statusInfo.step >= 2 ? '' : 'color: #94a3b8; font-weight: 600;'}">Shipped</div>
              <div class="zapvi-timeline-date">${statusInfo.step >= 2 ? 'Hub Dispatched' : 'Pending'}</div>
            </div>
            <div class="zapvi-timeline-node">
              <div class="zapvi-timeline-dot" style="${statusInfo.step >= 3 ? '' : 'background: #cbd5e1;'}">
                ${statusInfo.step >= 3 ? '<i class="fa-solid fa-check"></i>' : ''}
              </div>
              <div class="zapvi-timeline-label" style="${statusInfo.step >= 3 ? '' : 'color: #94a3b8; font-weight: 600;'}">Out for delivery</div>
              <div class="zapvi-timeline-date">${statusInfo.step >= 3 ? 'In delivery' : 'Awaiting dispatch'}</div>
            </div>
            <div class="zapvi-timeline-node">
              <div class="zapvi-timeline-dot" style="${statusInfo.step >= 4 ? '' : 'background: #cbd5e1;'}">
                ${statusInfo.step >= 4 ? '<i class="fa-solid fa-check"></i>' : ''}
              </div>
              <div class="zapvi-timeline-label" style="${statusInfo.step >= 4 ? '' : 'color: #94a3b8; font-weight: 600;'}">Delivered</div>
              <div class="zapvi-timeline-date">${statusInfo.step >= 4 ? 'Doorstep handover complete' : 'Not yet delivered'}</div>
            </div>
          </div>
          
          <div style="margin-top: 18px; padding-top: 14px; border-top: 1px dashed #e2e8f0; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;">
            <a href="https://wa.me/919622605714?text=${waMessage}" target="_blank" rel="noopener" style="font-size: 13px; font-weight: 700; color: #0f172a; text-decoration: underline; cursor: pointer;">
              See all updates ⌵
            </a>
            <span style="font-size: 12px; color: #64748b; font-weight: 600;">
              Carrier: <strong>JK Express Delivery (Pattan Hub)</strong>
            </span>
          </div>

          <!-- Zapvi Pill Bar (Media 1) -->
          <div class="zapvi-tracking-pill-bar">
            <div style="font-size: 13.5px; color: #1e293b; font-weight: 700; display: flex; align-items: center; gap: 8px;">
              <i class="fa-solid fa-truck-fast" style="color: #f59e0b;"></i>
              <span>Standard Delivery</span>
            </div>
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
              <a class="zapvi-track-btn" href="https://wa.me/919622605714?text=${waMessage}" target="_blank" rel="noopener" style="text-decoration:none;">
                <i class="fa-solid fa-location-crosshairs"></i> Ask about tracking
              </a>
              <button type="button" class="zapvi-invoice-btn" onclick="printOrderReceipt('${safeOrderId}')">
                <i class="fa-solid fa-file-invoice"></i> Tax Invoice
              </button>
            </div>
          </div>
        </div>

        <!-- Product Summary Row -->
        <div class="fk-item-row" style="background: white; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px;">
          ${orderImgSrc ? `<img src="${orderImgSrc}" alt="${o.product}" class="fk-thumb" onerror="this.src='images/logo-app.png'" loading="lazy">` : ''}
          <div class="fk-item-details">
            <h4 class="fk-item-title">${o.product}</h4>
            
            <div class="fk-item-meta">
              <p style="margin: 0;"><strong>Recipient:</strong> ${(o.name && !o.name.match(/^[6789]\d{9}$/)) ? o.name : 'Customer'} (${getValidCustomerPhone(o) || o.phone || 'N/A'}${o.userEmail || o.email ? ' • ' + (o.userEmail || o.email) : ''})</p>
              <p style="margin: 4px 0 0;"><strong>Address:</strong> ${o.address || 'Delivery Address, Pattan 193121'}</p>
            </div>

            ${isCod ? `
              <div style="margin-top: 10px; font-size: 11.5px; color: #b45309; background: #fef3c7; border: 1px solid #fde68a; padding: 4px 10px; border-radius: 6px; display: inline-flex; align-items: center; gap: 6px; font-weight: 700;">
                <i class="fa-solid fa-hand-holding-dollar"></i> Cash on Delivery (Pay ₹${o.amount || 0} at Doorstep)
              </div>
            ` : `
              <div style="margin-top: 10px; font-size: 11.5px; color: #15803d; background: #f0fdf4; border: 1px solid #bbf7d0; padding: 4px 10px; border-radius: 6px; display: inline-flex; align-items: center; gap: 6px; font-weight: 700;">
                <i class="fa-solid fa-circle-check"></i> Paid Online (Prepaid Txn: ${o.txnId || 'PAID'})
              </div>
            `}

            ${(!isOwner && !isLocked) ? `
              <div style="margin-top: 8px; font-size: 12px; color: #1e3a8a; background: #eff6ff; border: 1.5px dashed #3b82f6; padding: 6px 12px; border-radius: 8px; display: inline-flex; align-items: center; gap: 8px;">
                <span style="font-size: 14px;">🔐</span>
                <span>Delivery OTP: <strong style="font-size: 15px; letter-spacing: 2px; color: #1d4ed8; font-family: monospace;">${getOrderDeliveryOtp(o)}</strong> <span style="font-size: 10.5px; color: #64748b; font-weight: 600;">(Share with Wishmaster upon doorstep delivery)</span></span>
              </div>
            ` : ''}
          </div>

          <div class="fk-price-box">
            <div style="font-size: 12px; color: #64748b; font-weight: 600;">${isCod ? 'To Collect (COD)' : 'Total Paid'}</div>
            <div class="fk-price-val">₹${o.amount || 0}</div>
            <span style="font-size: 11px; font-weight: 700; color: ${isCod ? '#b45309' : '#16a34a'};">${isCod ? 'Pay on Doorstep (COD)' : 'Prepaid Online'}</span>
          </div>
        </div>

        <!-- Zapvi Order Secondary Actions (Cancel, WhatsApp) -->
        <div style="border-top: 1px solid #f1f5f9; margin-top: 16px; padding-top: 12px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            ${(o.status === 'Delivered') ? `
              <a href="https://wa.me/919622605714?text=${encodeURIComponent('Hi JK Study Hub, I received my order ' + safeOrderId + ' (' + o.product + ') and would like to share feedback: ')}" target="_blank" rel="noopener" style="background: #fefce8; color: #854d0e; border: 1.5px solid #fef08a; padding: 8px 14px; border-radius: 8px; font-size: 12.5px; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; text-decoration: none;">
                <i class="fa-brands fa-whatsapp"></i> Share Feedback
              </a>
            ` : ''}

            ${(!isLocked) ? `
              <button type="button" onclick="cancelOrderByCustomer('${safeOrderId}')" style="background: #fff; color: #dc2626; border: 1px solid #fca5a5; padding: 8px 14px; border-radius: 8px; font-size: 12.5px; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; transition: all 0.2s;">
                <i class="fa-solid fa-xmark"></i> Cancel Order
              </button>
            ` : ''}
          </div>
          
          <a href="https://wa.me/919622605714?text=${waMessage}" target="_blank" rel="noopener" style="background: #25d366; color: white; text-decoration: none; padding: 8px 16px; border-radius: 8px; font-size: 12.5px; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 2px 6px rgba(37,211,102,0.25);">
            <i class="fa-brands fa-whatsapp" style="font-size: 15px;"></i> Need Help? (WhatsApp)
          </a>
        </div>
      </div>
    `;
  });
  
  container.innerHTML = filterTabsHtml + html;
}

function renderAccountWishlist() {
  const container = document.getElementById('wishlistContainer');
  if(!container) return;
  const w = getWishlist();
  if (w.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="padding-top: 40px; margin:0 auto;">
        <div class="icon-container"><img src="https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/Smilies/Broken%20Heart.png" style="width:80%; "></div>
        <h3>Your wishlist is empty</h3>
        <p>Save items you love here to easily find them later.</p>
        <a href="store.html" class="yellow-btn" style="width:auto; padding: 10px 30px;">Keep shopping</a>
      </div>
    `;
    return;
  }
  // Render using existing logic but adapted for this container
  let html = `<div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap:20px;">`;
  w.forEach(item => {
    html += `
      <div class="product-card" style="border-radius:12px; box-shadow:none; border:1px solid #e2e8f0;">
        <button class="wishlist-icon active" onclick="toggleFavorite(this, '${item.name}')" style="top:10px; right:10px;"><i class="fa-solid fa-heart"></i></button>
        <img src="${item.image || item.img}" class="product-img" style="height:160px; object-fit:cover;" onerror="this.src='https://placehold.co/400x300?text=JK+Study+Hub'">
        <div class="product-info" style="padding:15px;">
          <div class="product-title" style="font-size:15px; margin-bottom:10px;">${item.name}</div>
          <div class="product-footer" style="margin-top:auto;">
            <div class="product-price" style="font-size:16px;">₹${item.price}</div>
            <button class="buy-btn" onclick="addToCart('${item.name}', ${item.price}, 'standard', '${item.category}')" style="padding:6px 12px; font-size:13px;">Add <i class="fa-solid fa-cart-shopping"></i></button>
          </div>
        </div>
      </div>
    `;
  });
  html += `</div>`;
  container.innerHTML = html;
}

function renderAddresses() {
  const user = getCurrentUser();
  if (!user) return renderAccountDashboard();
  
  const container = document.getElementById('addressesListContainer');
  if(!container) return;
  
  let addresses = JSON.parse(localStorage.getItem('jk_saved_addresses') || '[]');
  
  if (addresses.length === 0) {
    container.innerHTML = `
      <div class="empty-state" style="padding-top: 40px;">
        <div class="icon-container"><img src="https://raw.githubusercontent.com/Tarikul-Islam-Anik/Animated-Fluent-Emojis/master/Emojis/Travel%20and%20places/House.png" style="width:80%; "></div>
        <h3>No saved addresses</h3>
        <p>Add an address to checkout faster next time.</p>
        <button class="yellow-btn" style="width:auto; padding: 10px 30px;" onclick="addNewAddress()">Add Address</button>
      </div>
    `;
    return;
  }
  
  let html = '';
  addresses.forEach((adr, idx) => {
    html += `
      <div style="background:white; border:1px solid #e2e8f0; border-radius:12px; padding:20px; margin-bottom:15px; position:relative;">
        <button onclick="deleteAddress(${idx})" style="position:absolute; top:20px; right:20px; background:none; border:none; color:#ef4444; cursor:pointer; font-size:16px;"><i class="fa-regular fa-trash-can"></i></button>
        <div style="font-weight:700; color:#1e293b; margin-bottom:8px; font-size:16px;">${adr.name} <span style="font-size:11px; background:#f1f5f9; padding:2px 8px; border-radius:10px; margin-left:8px; color:#64748b; font-weight:800;">${adr.type || 'HOME'}</span></div>
        <div style="color:#475569; font-size:14px; margin-bottom:5px;">${adr.phone}</div>
        <div style="color:#64748b; font-size:14px; line-height:1.5; max-width:85%;">${adr.fullAddress}</div>
      </div>
    `;
  });
  container.innerHTML = html;
}

function addNewAddress() {
  const name = prompt("Enter full name for this address:");
  if(!name) return;
  const phone = prompt("Enter phone number for this address:");
  if(!phone) return;
  const address = prompt("Enter full delivery address (Street, Landmark, Pincode):");
  if(!address) return;
  
  let addresses = JSON.parse(localStorage.getItem('jk_saved_addresses') || '[]');
  addresses.push({ name: name, phone: phone, fullAddress: address, type: 'HOME' });
  localStorage.setItem('jk_saved_addresses', JSON.stringify(addresses));
  renderAddresses();
}

function deleteAddress(idx) {
  if(!confirm("Delete this address?")) return;
  let addresses = JSON.parse(localStorage.getItem('jk_saved_addresses') || '[]');
  addresses.splice(idx, 1);
  localStorage.setItem('jk_saved_addresses', JSON.stringify(addresses));
  renderAddresses();
}

function renderAccountDetails() {
  const user = getCurrentUser();
  if (!user) return renderAccountDashboard();
  
  const container = document.getElementById('accountDetailsContainer');
  if(!container) return;
  
  const firstName = (user.displayName || 'Student').split(' ')[0];
  const phone = String(user.phoneNumber || user.phone || '').replace('+91', '');
  
  container.innerHTML = `
    <div style="background:white; border:1px solid #e2e8f0; border-radius:12px; padding:25px;">
      <div style="margin-bottom: 20px;">
        <label style="display:block; font-size:12px; font-weight:700; color:#64748b; margin-bottom:5px;">FULL NAME</label>
        <div style="font-size:16px; font-weight:600; color:#1e293b; padding:10px 15px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px;">${user.displayName || 'Not Set'}</div>
      </div>
      <div style="margin-bottom: 20px;">
        <label style="display:block; font-size:12px; font-weight:700; color:#64748b; margin-bottom:5px;">MOBILE NUMBER</label>
        <div style="font-size:16px; font-weight:600; color:#1e293b; padding:10px 15px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; display:flex; justify-content:space-between;">
          <span>+91 ${phone}</span>
          <span style="color:#10b981; font-size:12px; font-weight:800;"><i class="fa-solid fa-circle-check"></i> VERIFIED</span>
        </div>
      </div>
      <div style="margin-bottom: 20px;">
        <label style="display:block; font-size:12px; font-weight:700; color:#64748b; margin-bottom:5px;">EMAIL ID</label>
        <div style="font-size:16px; font-weight:600; color:#1e293b; padding:10px 15px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px;">${user.email || 'Not Set'}</div>
      </div>
      
      <p style="font-size:13px; color:#94a3b8; margin-top:30px;">
        * Phone number cannot be changed as it is verified via OTP. To update your name or email, please contact support.
      </p>
    </div>
  `;
}

// Hook into updateAuthUI so that when user logs in via OTP on the account page, it re-renders
const originalUpdateAuthUI = updateAuthUI;
updateAuthUI = function() {
  originalUpdateAuthUI();
  if (typeof renderAccountDashboard === 'function') {
    renderAccountDashboard();
  }
};

function resendOTP(e) {
  if (e) e.preventDefault();
  const resendBtn = document.getElementById('resendOtpBtn');
  if (resendBtn.style.pointerEvents === 'none') return;
  
  const phone = document.getElementById('authPhoneNumber').value.trim();
  if (!phone) return backToPhoneStep1();
  
  resendBtn.innerText = 'Sending...';
  resendBtn.style.color = '#94a3b8';
  resendBtn.style.pointerEvents = 'none';
  
  const scriptEndpoint = (typeof SCRIPT_URL !== 'undefined' ? SCRIPT_URL : 'https://script.google.com/macros/s/AKfycbw2onZMdMGJ2Z3Hzgr35yZUo-fl1UYNU5X-a9RS5EeXwKg86xBc0u6Tm3bk4fsOXd5rPA/exec');
  
  fetch(scriptEndpoint + '?action=send_otp&phone=' + encodeURIComponent(phone) + '&t=' + Date.now())
    .then(r => r.json())
    .then(data => {
       if (data.status === 'success') {
         if (typeof showToast === 'function') showToast("📱 New OTP sent to your phone!");
         let countdown = 30;
         resendBtn.innerText = 'Wait ' + countdown + 's';
         const timer = setInterval(() => {
           countdown--;
           resendBtn.innerText = 'Wait ' + countdown + 's';
           if (countdown <= 0) {
             clearInterval(timer);
             resendBtn.innerText = 'Resend OTP';
             resendBtn.style.color = '#2563eb';
             resendBtn.style.pointerEvents = 'auto';
           }
         }, 1000);
       } else {
         throw new Error(data.message);
       }
    })
    .catch(err => {
       resendBtn.innerText = 'Resend OTP';
       resendBtn.style.color = '#2563eb';
       resendBtn.style.pointerEvents = 'auto';
       const msgEl = document.getElementById('otpErrorMsg');
       if (msgEl) {
         msgEl.innerText = "Error sending OTP. Please try again.";
         msgEl.style.display = 'block';
       }
    });
}


// ==========================================
// SWIPEABLE PHOTO CAROUSEL & BOOK DETAILS MODAL
// ==========================================

const BOOK_CATALOG_DATA = [
  {
    "name": "Atomic Habits",
    "author": "James Clear",
    "mrp": 499,
    "price": 249,
    "category": "books",
    "badge": "✨ Featured",
    "desc": "An easy and proven way to build good habits and break bad ones. The #1 self-discipline handbook for students and high achievers.",
    "length": "19.8 cm",
    "width": "12.9 cm",
    "thickness": "2.4 cm",
    "pages": "320 pgs",
    "paper": "70 GSM Cream Paper",
    "photos": [
      "images/books/atomic-habits-1.webp",
      "images/books/atomic-habits-2.webp",
      "images/books/atomic-habits-3.webp",
      "images/books/atomic-habits-4.webp"
    ],
    "dimSvg": "images/books/atomic-habits-4.webp",
    "allImages": [
      "images/books/atomic-habits-1.webp",
      "images/books/atomic-habits-2.webp",
      "images/books/atomic-habits-3.webp",
      "images/books/atomic-habits-4.webp"
    ]
  },
  {
    "name": "The Psychology of Money",
    "author": "Morgan Housel",
    "mrp": 399,
    "price": 220,
    "category": "books",
    "badge": "Youth Favorite",
    "desc": "Timeless lessons on wealth, greed, and happiness. Crucial financial wisdom every young student should understand before college.",
    "length": "19.8 cm",
    "width": "12.9 cm",
    "thickness": "2.0 cm",
    "pages": "256 pgs",
    "paper": "70 GSM Cream Paper",
    "photos": [
      "images/books/psychology-of-money-1.webp",
      "images/books/psychology-of-money-2.webp",
      "images/books/psychology-of-money-3.webp",
      "images/books/psychology-of-money-4.webp"
    ],
    "dimSvg": "images/books/psychology-of-money-4.webp",
    "allImages": [
      "images/books/psychology-of-money-1.webp",
      "images/books/psychology-of-money-2.webp",
      "images/books/psychology-of-money-3.webp",
      "images/books/psychology-of-money-4.webp"
    ]
  },
  {
    "name": "Deep Work",
    "author": "Cal Newport",
    "mrp": 499,
    "price": 240,
    "category": "books",
    "badge": "Exam Prep Must-Have",
    "desc": "Rules for focused success in a distracted world. Master deep study concentration for NEET, JEE, and competitive exams.",
    "length": "19.8 cm",
    "width": "12.8 cm",
    "thickness": "2.2 cm",
    "pages": "304 pgs",
    "paper": "70 GSM Natural Paper",
    "photos": [
      "images/books/deep-work-1.webp",
      "images/books/deep-work-2.webp",
      "images/books/deep-work-3.webp",
      "images/books/deep-work-4.webp"
    ],
    "dimSvg": "images/books/deep-work-4.webp",
    "allImages": [
      "images/books/deep-work-1.webp",
      "images/books/deep-work-2.webp",
      "images/books/deep-work-3.webp",
      "images/books/deep-work-4.webp"
    ]
  },
  {
    "name": "The Alchemist",
    "author": "Paulo Coelho",
    "mrp": 350,
    "price": 180,
    "category": "books",
    "badge": "Inspiring Classic",
    "desc": "A magical fable about following your dream. Beautiful, simple English prose that boosts reading fluency and vocabulary.",
    "length": "19.8 cm",
    "width": "12.9 cm",
    "thickness": "1.6 cm",
    "pages": "208 pgs",
    "paper": "70 GSM Soft White",
    "photos": [
      "images/books/the-alchemist-1.webp",
      "images/books/the-alchemist-2.webp",
      "images/books/the-alchemist-3.webp",
      "images/books/the-alchemist-4.webp"
    ],
    "dimSvg": "images/books/the-alchemist-4.webp",
    "allImages": [
      "images/books/the-alchemist-1.webp",
      "images/books/the-alchemist-2.webp",
      "images/books/the-alchemist-3.webp",
      "images/books/the-alchemist-4.webp"
    ]
  },
  {
    "name": "The Kite Runner",
    "author": "Khaled Hosseini",
    "mrp": 499,
    "price": 260,
    "category": "books",
    "badge": "Epic Masterpiece",
    "desc": "An unforgettable, heartbreaking story of the unlikely friendship between a wealthy boy and the son of his father's servant in Afghanistan.",
    "length": "19.8 cm",
    "width": "12.9 cm",
    "thickness": "2.6 cm",
    "pages": "384 pgs",
    "paper": "70 GSM Cream Paper",
    "photos": [
      "images/books/the-kite-runner-1.webp",
      "images/books/the-kite-runner-2.webp",
      "images/books/the-kite-runner-3.webp",
      "images/books/the-kite-runner-4.webp"
    ],
    "dimSvg": "images/books/the-kite-runner-4.webp",
    "allImages": [
      "images/books/the-kite-runner-1.webp",
      "images/books/the-kite-runner-2.webp",
      "images/books/the-kite-runner-3.webp",
      "images/books/the-kite-runner-4.webp"
    ]
  },
  {
    "name": "A Thousand Splendid Suns",
    "author": "Khaled Hosseini",
    "mrp": 499,
    "price": 260,
    "category": "books",
    "badge": "Emotional Journey",
    "desc": "A breathtaking story of two women brought together by war and tragedy in Kabul. Unputdownable modern literature.",
    "length": "19.8 cm",
    "width": "12.9 cm",
    "thickness": "2.8 cm",
    "pages": "432 pgs",
    "paper": "70 GSM Cream Paper",
    "photos": [
      "images/books/thousand-splendid-suns-1.webp",
      "images/books/thousand-splendid-suns-2.webp",
      "images/books/thousand-splendid-suns-3.webp",
      "images/books/thousand-splendid-suns-4.webp"
    ],
    "dimSvg": "images/books/thousand-splendid-suns-4.webp",
    "allImages": [
      "images/books/thousand-splendid-suns-1.webp",
      "images/books/thousand-splendid-suns-2.webp",
      "images/books/thousand-splendid-suns-3.webp",
      "images/books/thousand-splendid-suns-4.webp"
    ]
  },
  {
    "name": "Secrets of Divine Love",
    "author": "A. Helwa",
    "mrp": 599,
    "price": 299,
    "category": "books",
    "badge": "Spiritual Bestseller",
    "desc": "A heart-centered, practical guide to using the Quran and Islamic spirituality to awaken divine love, peace, and hope.",
    "length": "21.6 cm",
    "width": "14.0 cm",
    "thickness": "2.6 cm",
    "pages": "400 pgs",
    "paper": "80 GSM Royal White",
    "photos": [
      "images/books/secrets-of-divine-love-1.webp",
      "images/books/secrets-of-divine-love-2.webp",
      "images/books/secrets-of-divine-love-3.webp",
      "images/books/secrets-of-divine-love-4.webp"
    ],
    "dimSvg": "images/books/secrets-of-divine-love-4.webp",
    "allImages": [
      "images/books/secrets-of-divine-love-1.webp",
      "images/books/secrets-of-divine-love-2.webp",
      "images/books/secrets-of-divine-love-3.webp",
      "images/books/secrets-of-divine-love-4.webp"
    ]
  },
  {
    "name": "Reclaim Your Heart",
    "author": "Yasmin Mogahed",
    "mrp": 450,
    "price": 250,
    "category": "books",
    "badge": "Mental Peace Guide",
    "desc": "Manual on freeing the heart from life's attachments, overcoming emotional pain, and staying mentally strong as a student.",
    "length": "20.3 cm",
    "width": "13.3 cm",
    "thickness": "1.8 cm",
    "pages": "240 pgs",
    "paper": "70 GSM Cream Paper",
    "photos": [
      "images/books/reclaim-your-heart-1.webp",
      "images/books/reclaim-your-heart-2.webp",
      "images/books/reclaim-your-heart-3.webp",
      "images/books/reclaim-your-heart-4.webp"
    ],
    "dimSvg": "images/books/reclaim-your-heart-4.webp",
    "allImages": [
      "images/books/reclaim-your-heart-1.webp",
      "images/books/reclaim-your-heart-2.webp",
      "images/books/reclaim-your-heart-3.webp",
      "images/books/reclaim-your-heart-4.webp"
    ]
  },
  {
    "name": "Wings of Fire",
    "author": "A.P.J. Abdul Kalam",
    "mrp": 395,
    "price": 199,
    "category": "books",
    "badge": "National Inspiration",
    "desc": "Inspiring autobiography of Dr. Kalam\u2014from a humble boy in Rameswaram to leading India's space and missile programs.",
    "length": "19.8 cm",
    "width": "13.0 cm",
    "thickness": "1.5 cm",
    "pages": "180 pgs",
    "paper": "70 GSM Soft White",
    "photos": [
      "images/books/wings-of-fire-1.webp",
      "images/books/wings-of-fire-2.webp",
      "images/books/wings-of-fire-3.webp",
      "images/books/wings-of-fire-4.webp"
    ],
    "dimSvg": "images/books/wings-of-fire-4.webp",
    "allImages": [
      "images/books/wings-of-fire-1.webp",
      "images/books/wings-of-fire-2.webp",
      "images/books/wings-of-fire-3.webp",
      "images/books/wings-of-fire-4.webp"
    ]
  },
  {
    "name": "Lucent's General Knowledge",
    "author": "Lucent Publication",
    "mrp": 420,
    "price": 250,
    "category": "books",
    "badge": "Exam Rank Booster",
    "desc": "Essential handbook covering Indian History, Polity, Geography, Economy, and General Science. The Bible for JKSSB & SSC exams.",
    "length": "24.0 cm",
    "width": "18.0 cm",
    "thickness": "2.8 cm",
    "pages": "450 pgs",
    "paper": "65 GSM Crisp White",
    "photos": [
      "images/books/lucent-gk-1.webp",
      "images/books/lucent-gk-2.webp",
      "images/books/lucent-gk-3.webp",
      "images/books/lucent-gk-4.webp"
    ],
    "dimSvg": "images/books/lucent-gk-4.webp",
    "allImages": [
      "images/books/lucent-gk-1.webp",
      "images/books/lucent-gk-2.webp",
      "images/books/lucent-gk-3.webp",
      "images/books/lucent-gk-4.webp"
    ]
  },
  {
    "name": "Wren & Martin English Grammar",
    "author": "P.C. Wren & H. Martin",
    "mrp": 550,
    "price": 290,
    "category": "books",
    "badge": "Grammar Foundation",
    "desc": "High School English Grammar and Composition. Comprehensive rules, sentence structures, vocabulary, and writing techniques.",
    "length": "24.0 cm",
    "width": "18.0 cm",
    "thickness": "3.2 cm",
    "pages": "520 pgs",
    "paper": "70 GSM Natural White",
    "photos": [
      "images/books/wren-martin-1.webp",
      "images/books/wren-martin-2.webp",
      "images/books/wren-martin-3.webp",
      "images/books/wren-martin-4.webp"
    ],
    "dimSvg": "images/books/wren-martin-4.webp",
    "allImages": [
      "images/books/wren-martin-1.webp",
      "images/books/wren-martin-2.webp",
      "images/books/wren-martin-3.webp",
      "images/books/wren-martin-4.webp"
    ]
  }
];

function cycleCardPhoto(cardId, delta, event) {
  if (event) { event.preventDefault(); event.stopPropagation(); }
  const container = document.getElementById(cardId);
  if (!container) return;
  
  const imgs = container.querySelectorAll('.carousel-img');
  const dots = container.querySelectorAll('.carousel-dot');
  if (imgs.length <= 1) return;
  
  let activeIndex = 0;
  imgs.forEach((img, idx) => {
    if (img.classList.contains('active')) activeIndex = idx;
  });
  
  imgs[activeIndex].classList.remove('active');
  if (dots[activeIndex]) dots[activeIndex].classList.remove('active');
  
  let nextIndex = (activeIndex + delta + imgs.length) % imgs.length;
  imgs[nextIndex].classList.add('active');
  if (dots[nextIndex]) dots[nextIndex].classList.add('active');
}

function setCardPhoto(cardId, index, event) {
  if (event) { event.preventDefault(); event.stopPropagation(); }
  const container = document.getElementById(cardId);
  if (!container) return;
  
  const imgs = container.querySelectorAll('.carousel-img');
  const dots = container.querySelectorAll('.carousel-dot');
  
  imgs.forEach((img, idx) => {
    if (idx === index) img.classList.add('active');
    else img.classList.remove('active');
  });
  
  dots.forEach((dot, idx) => {
    if (idx === index) dot.classList.add('active');
    else dot.classList.remove('active');
  });
}

// Touch swipe support for card carousels
function initCardSwipes() {
  document.querySelectorAll('.swipe-photo-container').forEach(el => {
    if (el.dataset.swipeInitialized === 'true') return;
    el.dataset.swipeInitialized = 'true';

    let startX = 0;
    let startY = 0;
    let isSwiping = false;
    let hasMoved = false;

    el.addEventListener('touchstart', e => {
      if (!e.touches || e.touches.length === 0) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      isSwiping = true;
      hasMoved = false;
    }, { passive: true });

    el.addEventListener('touchmove', e => {
      if (!isSwiping || !e.touches || e.touches.length === 0) return;
      const currentX = e.touches[0].clientX;
      const currentY = e.touches[0].clientY;
      if (Math.abs(currentX - startX) > 10) {
        hasMoved = true;
      }
    }, { passive: true });
    
    el.addEventListener('touchend', e => {
      if (!isSwiping || !e.changedTouches || e.changedTouches.length === 0) return;
      isSwiping = false;
      const endX = e.changedTouches[0].clientX;
      const endY = e.changedTouches[0].clientY;
      const diffX = startX - endX;
      const diffY = startY - endY;
      
      // Horizontal swipe threshold: 25px, with horizontal travel greater than vertical travel
      if (Math.abs(diffX) > 25 && Math.abs(diffX) > Math.abs(diffY)) {
        if (diffX > 0) cycleCardPhoto(el.id, 1);
        else cycleCardPhoto(el.id, -1);
      }
    }, { passive: true });

    // Suppress modal open if user was swiping photos
    el.addEventListener('click', e => {
      if (hasMoved) {
        e.preventDefault();
        e.stopPropagation();
        hasMoved = false;
      }
    }, true);
  });
}

// Ensure swipe initialization runs whether DOM is already ready or loading
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCardSwipes);
} else {
  initCardSwipes();
}

let currentModalImages = [];
let currentModalIndex = 0;
let currentModalBook = null;


// =========================================================================
// NIGHT STUDY DARK MODE ENGINE (OLED Midnight Obsidian Theme)
// =========================================================================
function toggleNightStudyMode() {
  const isDark = document.body.classList.toggle('dark-mode');
  try {
    localStorage.setItem('jk_night_study_mode', isDark ? 'true' : 'false');
  } catch(e) {}
  updateNightStudyIcon(isDark);
  if (typeof showToast === 'function') {
    showToast(isDark ? '🌙 Night Study Mode Activated' : '☀️ Day Mode Activated');
  }
}

function updateNightStudyIcon(isDark) {
  const btn = document.getElementById('nightStudyToggleBtn');
  if (btn) {
    btn.innerHTML = isDark ? '<i class="fa-solid fa-sun" style="color:#f59e0b;"></i>' : '<i class="fa-solid fa-moon"></i>';
    btn.title = isDark ? 'Switch to Day Mode' : 'Night Study Dark Mode';
  }
}

function initNightStudyTheme() {
  try {
    const saved = localStorage.getItem('jk_night_study_mode');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = saved === 'true' || (saved === null && prefersDark);
    if (isDark) {
      document.body.classList.add('dark-mode');
    } else {
      document.body.classList.remove('dark-mode');
    }
    updateNightStudyIcon(isDark);
  } catch(e) {}
}

// Auto-run theme initialization
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNightStudyTheme);
  } else {
    initNightStudyTheme();
  }
}


// =========================================================================
// KASHMIR PINCODE & LIVE DELIVERY ESTIMATOR
// =========================================================================
const KASHMIR_PINCODE_DB = {
  '190': { district: 'Srinagar' },
  '191': { district: 'Ganderbal / Kupwara' },
  '192': { district: 'Anantnag / Pulwama' },
  '193': { district: 'Baramulla' },
  '194': { district: 'Ladakh / Kargil' },
  '180': { district: 'Jammu City' },
  '181': { district: 'Samba / RS Pura' },
  '182': { district: 'Udhampur / Reasi' },
  '184': { district: 'Kathua' },
  '185': { district: 'Rajouri / Poonch' }
};

function getKashmirPincodeInfo(pincode) {
  const pin = String(pincode || '').trim().replace(/\D/g, '');
  if (pin.length < 3) return null;
  const prefix = pin.substring(0, 3);
  return KASHMIR_PINCODE_DB[prefix] || { district: 'Kashmir Region' };
}

function applyModalPincodeCheck(customPin) {
  const input = document.getElementById('modalPincodeInput');
  const pin = String(customPin || (input ? input.value : '')).trim().replace(/\D/g, '');
  const textEl = document.getElementById('modalDeliveryEstimateText');
  const countEl = document.getElementById('modalDeliveryCountdown');
  const picker = document.getElementById('modalDistrictPicker');

  if (!/^\d{6}$/.test(pin)) {
    if (typeof showToast === 'function') showToast('⚠️ Please enter a valid 6-digit Pincode');
    return;
  }

  const info = getKashmirPincodeInfo(pin);
  if (input) input.value = pin;
  try {
    localStorage.setItem('jk_delivery_pincode', pin);
  } catch(e) {}

  if (textEl) {
    textEl.innerHTML = `<i class="fa-solid fa-truck-fast"></i> Delivery options for <strong>${safeEscape(info.district)}</strong> (${pin}); confirm availability and charges at checkout.`;
  }
  if (countEl) {
    countEl.textContent = 'Delivery timing is confirmed after PIN verification and order review.';
  }
  if (picker && info.district) {
    // Sync picker if option matches
    for (let opt of picker.options) {
      if (info.district.toLowerCase().includes(opt.value.toLowerCase())) {
        picker.value = opt.value;
        break;
      }
    }
  }

  if (typeof showToast === 'function' && !customPin) {
    showToast(`📍 PIN saved. Confirm delivery availability and charges at checkout.`);
  }
}


// =========================================================================
// FREQUENTLY BOUGHT TOGETHER (SEMESTER COMBO BUNDLE WIDGET)
// =========================================================================
const AUTO_COMBO_DISCOUNT = 40;

const BOOK_BUNDLES_DATA = {
  "Atomic Habits": {
    companion: "Deep Work",
    companionPrice: 249,
    companionImg: "images/books/deep-work-1.webp"
  },
  "The Psychology of Money": {
    companion: "Atomic Habits",
    companionPrice: 249,
    companionImg: "images/books/atomic-habits-1.webp"
  },
  "Deep Work": {
    companion: "Atomic Habits",
    companionPrice: 249,
    companionImg: "images/books/atomic-habits-1.webp"
  },
  "The Alchemist": {
    companion: "Wings of Fire",
    companionPrice: 229,
    companionImg: "images/books/wings-of-fire-1.webp"
  },
  "Lucent's General Knowledge": {
    companion: "Wren & Martin English Grammar",
    companionPrice: 249,
    companionImg: "images/books/wren-martin-1.webp"
  },
  "default": {
    companion: "Atomic Habits",
    companionPrice: 249,
    companionImg: "images/books/atomic-habits-1.webp"
  }
};

function renderFrequentlyBoughtTogether(bookName) {
  const container = document.getElementById('modalFrequentlyBoughtWidget');
  if (!container) return;

  const bundle = BOOK_BUNDLES_DATA[bookName] || BOOK_BUNDLES_DATA['default'];
  const mainBook = BOOK_CATALOG_DATA.find(b => b.name === bookName) || (PRODUCT_CATALOG[bookName] ? { name: bookName, ...PRODUCT_CATALOG[bookName] } : { name: bookName, price: 249, allImages: ['images/books/atomic-habits-1.webp'] });
  const mainImg = (mainBook.allImages && mainBook.allImages[0]) || mainBook.image || 'images/books/atomic-habits-1.webp';

  const p1 = Number(getCustomPrice(mainBook.name, Number(mainBook.price) || 249)) || 249;
  const p2 = Number(getCustomPrice(bundle.companion, Number(bundle.companionPrice) || 249)) || 249;
  const regTotal = p1 + p2;
  const savings = Math.min(AUTO_COMBO_DISCOUNT, regTotal);
  const comboPrice = regTotal - savings;

  const safeMainName = safeEscape(mainBook.name);
  const safeCompanionName = safeEscape(bundle.companion);
  const comboTitle = `[COMBO PACK] ${safeMainName} + ${safeCompanionName}`;

  container.innerHTML = `
    <div class="frequently-bought-card">
      <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px;">
        <span style="font-size:13px; font-weight:800; color:#1e3a8a;"><i class="fa-solid fa-gift" style="color:#2563eb;"></i> Frequently Bought Together</span>
        <span style="background:#dcfce7; color:#166534; font-size:11px; font-weight:800; padding:2px 8px; border-radius:12px;">
          Save ₹${savings} Combo Discount
        </span>
      </div>

      <div class="bundle-products-strip">
        <img src="${mainImg}" class="bundle-item-thumb" alt="${safeMainName}">
        <span class="bundle-plus-icon">+</span>
        <img src="${bundle.companionImg}" class="bundle-item-thumb" alt="${safeCompanionName}">
        
        <div style="margin-left:auto; display:flex; flex-direction:column; align-items:flex-end;">
          <div style="font-size:12px; color:#64748b; text-decoration:line-through;">Regular Total: ₹${regTotal}</div>
          <div style="font-size:19px; font-weight:800; color:#0f172a;">Combo Price: ₹${comboPrice}</div>
        </div>
      </div>

      <div style="font-size:12px; color:#475569; margin-bottom:10px;">
        • <strong>${safeMainName}</strong> (₹${p1})<br>
        • <strong>${safeCompanionName}</strong> (₹${p2})
      </div>

      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button type="button" onclick="addBundleToCart('${safeMainName}', '${safeCompanionName}', ${comboPrice}, ${savings}, ${regTotal})" class="bundle-cta-btn" style="flex:1; justify-content:center; padding:10px 14px; font-size:12.5px;">
          <i class="fa-solid fa-cart-plus"></i> Add Combo to Cart
        </button>
        <button type="button" onclick="openCheckout('${comboTitle.replace(/'/g, "\\'")}', ${comboPrice}, 'physical', 'books')" class="buy-btn" style="padding:10px 16px; font-size:12.5px; font-weight:800; border-radius:8px;">
          ⚡ Buy Combo (COD)
        </button>
      </div>
    </div>
  `;
}

function addBundleToCart(book1Name, book2Name, bundlePrice, bundleSavings, regularPrice) {
  const comboName = `[COMBO PACK] ${book1Name} + ${book2Name}`;
  const comboPrice = Number(bundlePrice);
  const comboSavings = Number(bundleSavings) || 0;
  const comboRegularPrice = Number(regularPrice) || comboPrice + comboSavings;

  const mainBook = (typeof BOOK_CATALOG_DATA !== 'undefined' ? BOOK_CATALOG_DATA.find(b => b.name === book1Name) : null) || (PRODUCT_CATALOG[book1Name] ? { name: book1Name, ...PRODUCT_CATALOG[book1Name] } : null);
  const img = (mainBook && (mainBook.image || (mainBook.allImages && mainBook.allImages[0]))) || 'images/logo-app.png';

  let cart = getCart();
  const existingIdx = cart.findIndex(i => i.name === comboName);

  if (existingIdx > -1) {
    cart[existingIdx].qty = (parseInt(cart[existingIdx].qty) || 1) + 1;
    cart[existingIdx].price = comboPrice;
    cart[existingIdx].comboSavings = comboSavings;
    cart[existingIdx].comboRegularPrice = comboRegularPrice;
  } else {
    cart.push({
      name: comboName,
      price: comboPrice,
      category: 'books',
      image: img,
      qty: 1,
      isCombo: true,
      comboDetails: `${book1Name} + ${book2Name}`,
      comboSavings: comboSavings,
      comboRegularPrice: comboRegularPrice
    });
  }

  saveCart(cart);
  if (typeof updateCartCount === 'function') updateCartCount();
  if (typeof showToast === 'function') {
    showToast(`🎉 "${comboName}" added to Cart together!`, 'cart.html', 'View Cart ➔');
  }
}


// =========================================================================
// ENHANCED VISUAL "LOOK INSIDE" READER (REAL 5-PAGE CHAPTER SPREADS + OPEN BOOK PHOTOS)
// =========================================================================
let currentPreviewPageIndex = 0;
let currentPreviewBookTitle = 'The Psychology of Money';
let currentPreviewMode = 'reader'; // 'reader' or 'photos'

const BOOK_INTERNAL_PHOTOS = {
  "The Psychology of Money": [
    { url: "images/books/psychology-of-money-3.webp", caption: "Original Interior Print Quality & Cream Paper (70 GSM)" },
    { url: "images/books/psychology-of-money-2.webp", caption: "Spine & Perfect Thermal Binding" },
    { url: "images/books/psychology-of-money-1.webp", caption: "Front Cover Paperback Edition" },
    { url: "images/books/psychology-of-money-4.webp", caption: "Back Cover with ISBN & Dimensions" }
  ],
  "Atomic Habits": [
    { url: "images/books/atomic-habits-3.webp", caption: "Interior Habit Loop Diagram & Chapter Print" },
    { url: "images/books/atomic-habits-2.webp", caption: "Spine & Durable Paperback Binding" },
    { url: "images/books/atomic-habits-1.webp", caption: "Front Cover Paperback Edition" },
    { url: "images/books/atomic-habits-4.webp", caption: "Back Cover & Dimensions" }
  ],
  "Deep Work": [
    { url: "images/books/deep-work-3.webp", caption: "Interior High-Contrast Print & Focus Tables" },
    { url: "images/books/deep-work-2.webp", caption: "Spine & Bound Pages" },
    { url: "images/books/deep-work-1.webp", caption: "Front Cover Paperback Edition" },
    { url: "images/books/deep-work-4.webp", caption: "Back Cover & Dimensions" }
  ],
  "The Alchemist": [
    { url: "images/books/the-alchemist-3.webp", caption: "Internal English Typography & Novel Spread" },
    { url: "images/books/the-alchemist-2.webp", caption: "Spine & Paperback Binding" },
    { url: "images/books/the-alchemist-1.webp", caption: "Front Cover Paperback Edition" },
    { url: "images/books/the-alchemist-4.webp", caption: "Back Cover & Dimensions" }
  ],
  "The Kite Runner": [
    { url: "images/books/the-kite-runner-3.webp", caption: "Crisp Novel Interior Pages & Dialogues" },
    { url: "images/books/the-kite-runner-2.webp", caption: "Spine & Book Thickness" },
    { url: "images/books/the-kite-runner-1.webp", caption: "Front Cover Paperback Edition" },
    { url: "images/books/the-kite-runner-4.webp", caption: "Back Cover & Dimensions" }
  ],
  "A Thousand Splendid Suns": [
    { url: "images/books/thousand-splendid-suns-3.webp", caption: "Internal Chapter Pages & Typography" },
    { url: "images/books/thousand-splendid-suns-2.webp", caption: "Spine & Thermal Binding" },
    { url: "images/books/thousand-splendid-suns-1.webp", caption: "Front Cover Paperback Edition" },
    { url: "images/books/thousand-splendid-suns-4.webp", caption: "Back Cover & Dimensions" }
  ],
  "Secrets of Divine Love": [
    { url: "images/books/secrets-of-divine-love-3.webp", caption: "Spiritual Poetry & Guided Chapter Spreads" },
    { url: "images/books/secrets-of-divine-love-2.webp", caption: "Spine & Premium Paperback Binding" },
    { url: "images/books/secrets-of-divine-love-1.webp", caption: "Front Cover Paperback Edition" },
    { url: "images/books/secrets-of-divine-love-4.webp", caption: "Back Cover & Dimensions" }
  ],
  "Reclaim Your Heart": [
    { url: "images/books/reclaim-your-heart-3.webp", caption: "Reflective Chapter Layout & Clean Typography" },
    { url: "images/books/reclaim-your-heart-2.webp", caption: "Spine & Binding" },
    { url: "images/books/reclaim-your-heart-1.webp", caption: "Front Cover Paperback Edition" },
    { url: "images/books/reclaim-your-heart-4.webp", caption: "Back Cover & Dimensions" }
  ],
  "Wings of Fire": [
    { url: "images/books/wings-of-fire-3.webp", caption: "Autobiography Chapters & Historical Notes" },
    { url: "images/books/wings-of-fire-2.webp", caption: "Spine & Binding" },
    { url: "images/books/wings-of-fire-1.webp", caption: "Front Cover Paperback Edition" },
    { url: "images/books/wings-of-fire-4.webp", caption: "Back Cover & Dimensions" }
  ],
  "Lucent's General Knowledge": [
    { url: "images/books/lucent-gk-3.webp", caption: "Tables, Maps & High-Yield GK Facts" },
    { url: "images/books/lucent-gk-2.webp", caption: "Spine & Thick Book Binding" },
    { url: "images/books/lucent-gk-1.webp", caption: "Front Cover Paperback Edition" },
    { url: "images/books/lucent-gk-4.webp", caption: "Back Cover & Dimensions" }
  ],
  "Wren & Martin English Grammar": [
    { url: "images/books/wren-martin-3.webp", caption: "Grammar Rules, Exercises & Verb Tables" },
    { url: "images/books/wren-martin-2.webp", caption: "Spine & Binding" },
    { url: "images/books/wren-martin-1.webp", caption: "Front Cover Paperback Edition" },
    { url: "images/books/wren-martin-4.webp", caption: "Back Cover & Dimensions" }
  ]
};

const COMPREHENSIVE_BOOK_PREVIEWS = {
  "The Psychology of Money": [
    {
      tabTitle: "Contents",
      chapterHeader: "TABLE OF CONTENTS & PREFACE",
      title: "The Psychology of Money: Timeless Lessons on Wealth, Greed, and Happiness",
      subtitle: "By Morgan Housel • Official Student Edition",
      dropCap: "T",
      leadText: "he premise of this book is that doing well with money has a little to do with how smart you are and a lot to do with how you behave. And behavior is hard to teach, even to really smart people.",
      bodyHtml: `
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 18px; margin: 16px 0; font-family: sans-serif; font-size: 13px;">
          <strong style="color: #0f172a; display: block; margin-bottom: 8px; font-size: 14px;">📖 Complete 20 Chapters Included in This Book:</strong>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px; color: #475569;">
            <div>1. No One's Crazy</div>
            <div>2. Luck &amp; Risk</div>
            <div>3. Never Enough</div>
            <div>4. Confounding Compounding</div>
            <div>5. Getting Wealthy vs. Staying Wealthy</div>
            <div>6. Tails, You Win</div>
            <div>7. Freedom</div>
            <div>8. Man in the Car Paradox</div>
            <div>9. Wealth is What You Don't See</div>
            <div>10. Save Money</div>
          </div>
          <div style="margin-top: 8px; font-size: 12px; color: #2563eb; font-weight: 700;">+ 10 More Chapters, Postscript &amp; Author's Confessions</div>
        </div>
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          A genius who loses control of their emotions can be a financial disaster. The opposite is also true. Ordinary folks with no financial education can be wealthy if they have a handful of behavioral skills that have nothing to do with formal intelligence.
        </p>
      `,
      quote: "Financial success is not a hard science. It is a soft skill, where how you behave is more important than what you know.",
      pageNumber: "Page 1 of 5"
    },
    {
      tabTitle: "Ch. 1 No One's Crazy",
      chapterHeader: "CHAPTER 1: NO ONE'S CRAZY",
      title: "The Janitor Who Left Millions vs. The Wall Street Banker",
      subtitle: "Why Your Experiences Shape How You Think About Money",
      dropCap: "R",
      leadText: "onald James Read was an American philanthropist, investor, janitor, and gas station attendant. Read grew up in rural Vermont, the first high school graduate in his family. He fixed cars at a gas station for 25 years and swept floors at JCPenney for 17 years.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          In 2014, Ronald Read died at age 92. And that's when the humble rural janitor made international headlines. In his will, Read left $2 million to his stepchildren and more than $6 million to his local hospital and library. Those who knew him were baffled. Where did he get all that money?
        </p>
        <div style="display: flex; gap: 12px; margin: 18px 0; font-family: sans-serif; flex-wrap: wrap;">
          <div style="flex: 1; min-width: 200px; background: #ecfdf5; border: 1.5px solid #a7f3d0; border-radius: 8px; padding: 12px;">
            <div style="font-weight: 800; color: #065f46; font-size: 13px;">👨‍🔧 Ronald Read (The Janitor)</div>
            <div style="font-size: 12px; color: #047857; margin-top: 4px;">• Lived frugally, bought blue-chip stocks.<br>• Let compound interest work for 50 years.<br>• <strong>Died with $8,000,000 net worth.</strong></div>
          </div>
          <div style="flex: 1; min-width: 200px; background: #fef2f2; border: 1.5px solid #fecaca; border-radius: 8px; padding: 12px;">
            <div style="font-weight: 800; color: #991b1b; font-size: 13px;">👔 Richard Fuscone (Harvard MBA)</div>
            <div style="font-size: 12px; color: #b91c1c; margin-top: 4px;">• Merrill Lynch Executive, borrowed heavily.<br>• Spent recklessly on an 11-bedroom mansion.<br>• <strong>Went completely bankrupt in 2008.</strong></div>
          </div>
        </div>
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          In no other industry does an amateur beat an expert so completely. You can't imagine a janitor performing open-heart surgery better than a Harvard surgeon. But in investing, Ronald Read completely outperformed the Harvard executive.
        </p>
      `,
      quote: "Doing well with money has a little to do with how smart you are and a lot to do with how you behave.",
      pageNumber: "Page 2 of 5"
    },
    {
      tabTitle: "Ch. 2 Luck & Risk",
      chapterHeader: "CHAPTER 2: LUCK & RISK",
      title: "Bill Gates, Lakeside School, and The Forgotten Friend",
      subtitle: "Nothing is as Good or as Bad as It Looks",
      dropCap: "I",
      leadText: "n 1968, there were roughly 303 million high-school-age people in the world. Out of all of them, only about 300 attended Lakeside School near Seattle, Washington. Lakeside was the only school in the entire world that had the foresight and money to buy a computer terminal.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          Bill Gates was an eighth-grader at Lakeside. Bill Gates possessed extraordinary vision, intellect, and work ethic. But as Bill Gates himself admitted: <em>'If there had been no Lakeside, there would have been no Microsoft.'</em> The odds of being in that school were roughly one in a million.
        </p>
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          Gates had a classmate named <strong>Kent Evans</strong> who was just as brilliant with computers. Kent and Bill planned to conquer the software world together. But before graduating high school, Kent died in a mountaineering accident. The odds of dying on a mountain in high school are also one in a million.
        </p>
      `,
      quote: "Luck and risk are doppelgängers. They are both the reality that every outcome in life is guided by forces other than individual effort.",
      pageNumber: "Page 3 of 5"
    },
    {
      tabTitle: "Ch. 3 Never Enough",
      chapterHeader: "CHAPTER 3: NEVER ENOUGH",
      title: "When Rich People Do Crazy Things for More",
      subtitle: "The Dangerous Art of Knowing When to Stop",
      dropCap: "R",
      leadText: "ajat Gupta was born in Kolkata, orphaned as a teenager, and rose by pure brilliance to become the CEO of McKinsey & Company, the most prestigious consulting firm on earth. By 2007, Gupta was worth over $100 million.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          Having a hundred million dollars meant he could buy anything a human being could ever desire. But Rajat Gupta wanted to be a billionaire. He sat on the board of Goldman Sachs, and when Warren Buffett agreed to invest $5 billion to save Goldman during the 2008 crash, Gupta called hedge fund manager Raj Rajaratnam seconds after the board meeting ended.
        </p>
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          Gupta leaked the inside information, got caught by federal wiretaps, and was sentenced to federal prison. He risked everything he had and needed for something he didn't need and didn't even keep.
        </p>
      `,
      quote: "There is no reason to risk what you have and need for what you don't have and don't need.",
      pageNumber: "Page 4 of 5"
    },
    {
      tabTitle: "Ch. 4 Compounding",
      chapterHeader: "CHAPTER 4: CONFOUNDING COMPOUNDING",
      title: "Warren Buffett's Real Secret Is Time, Not Genius",
      subtitle: "The Math of Exponential Growth",
      dropCap: "M",
      leadText: "ore than 2,000 books have been written analyzing Warren Buffett's investment genius. But almost none of them highlight the simplest, most powerful truth: Warren Buffett's skill is investing, but his secret is time.",
      bodyHtml: `
        <div style="background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 8px; padding: 14px 18px; margin: 16px 0; font-family: sans-serif;">
          <strong style="color: #166534; font-size: 13.5px;">📈 The Compounding Reality of Warren Buffett:</strong>
          <div style="margin-top: 6px; font-size: 13px; color: #15803d; line-height: 1.7;">
            • Buffett began serious investing at age 10.<br>
            • By age 30, his net worth was $1 million.<br>
            • Over <strong>99% of his total wealth was accumulated after his 50th birthday</strong>.<br>
            • If Buffett retired at 60 like ordinary people, virtually nobody would know his name today.
          </div>
        </div>
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          The highest returns don't produce the greatest wealth. Rather, good returns sustained uninterrupted for the longest period of time are what create exponential, mind-boggling riches.
        </p>
      `,
      quote: "Shut up and wait. Compounding only works if you give it decades to do its magic.",
      pageNumber: "Page 5 of 5"
    }
  ],

  "Atomic Habits": [
    {
      tabTitle: "Contents",
      chapterHeader: "TABLE OF CONTENTS & INTRODUCTION",
      title: "Atomic Habits: An Easy & Proven Way to Build Good Habits & Break Bad Ones",
      subtitle: "By James Clear • The #1 Self-Discipline Student Guide",
      dropCap: "T",
      leadText: "he fate of your life depends on the quality of your habits. With the same habits, you’ll end up with the same results. But with better habits, anything is possible.",
      bodyHtml: `
        <div style="background: #eff6ff; border: 1.5px solid #bfdbfe; border-radius: 8px; padding: 14px 18px; margin: 16px 0; font-family: sans-serif; font-size: 13px;">
          <strong style="color: #1e40af; display: block; margin-bottom: 6px;">The 4 Laws of Behavior Change Included in This Book:</strong>
          <div style="color: #1e3a8a; line-height: 1.7;">
            1. <strong>The 1st Law (Cue):</strong> Make it Obvious.<br>
            2. <strong>The 2nd Law (Craving):</strong> Make it Attractive.<br>
            3. <strong>The 3rd Law (Response):</strong> Make it Easy.<br>
            4. <strong>The 4th Law (Reward):</strong> Make it Satisfying.
          </div>
        </div>
      `,
      quote: "You do not rise to the level of your goals. You fall to the level of your systems.",
      pageNumber: "Page 1 of 5"
    },
    {
      tabTitle: "Ch. 1 1% Better",
      chapterHeader: "CHAPTER 1: THE SURPRISING POWER OF ATOMIC HABITS",
      title: "The British Cycling Miracle & The Aggregation of Marginal Gains",
      subtitle: "How Tiny Changes Lead to Massive Transformations",
      dropCap: "I",
      leadText: "n 2003, British Cycling hired Dave Brailsford as its new performance director. For nearly 100 years, British cyclists had been mediocrity personified—winning just a single Olympic gold medal and zero Tour de France titles.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          Brailsford believed in 'the aggregation of marginal gains'—the philosophy of searching for a tiny 1% improvement in everything you do. They redesigned bike saddles, tested outdoor aerodynamic fabrics, rubbed alcohol on tires, and searched for the exact pillow that gave riders the best sleep.
        </p>
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          Within five years, the British cycling team dominated the 2008 Beijing Olympics, winning 60% of all gold medals available. From 2007 to 2017, they won 178 world championships and five Tour de France victories.
        </p>
      `,
      quote: "If you get 1% better each day for one year, you'll end up thirty-seven times better by the time you're done.",
      pageNumber: "Page 2 of 5"
    },
    {
      tabTitle: "Ch. 2 Identity",
      chapterHeader: "CHAPTER 2: HOW YOUR HABITS SHAPE YOUR IDENTITY",
      title: "Outcome-Based vs. Identity-Based Habits",
      subtitle: "Why True Behavior Change is Identity Change",
      dropCap: "M",
      leadText: "any people begin the process of changing their habits by focusing on what they want to achieve. This leads to outcome-based habits. The alternative is to build identity-based habits.",
      bodyHtml: `
        <div style="display:flex; gap:12px; margin:16px 0; font-family:sans-serif; flex-wrap:wrap;">
          <div style="flex:1; min-width:180px; background:#fef2f2; border:1px solid #fecaca; border-radius:6px; padding:10px;">
            <strong style="color:#991b1b; font-size:12px;">Person A (Outcome Focus):</strong>
            <p style="font-size:12px; color:#7f1d1d; margin:4px 0 0;">When offered a cigarette: <em>'No thanks, I'm trying to quit.'</em> They still believe they are a smoker trying to behave differently.</p>
          </div>
          <div style="flex:1; min-width:180px; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:6px; padding:10px;">
            <strong style="color:#166534; font-size:12px;">Person B (Identity Focus):</strong>
            <p style="font-size:12px; color:#14532d; margin:4px 0 0;">When offered a cigarette: <em>'No thanks, I am not a smoker.'</em> It signals a shift in who they are.</p>
          </div>
        </div>
      `,
      quote: "Every action you take is a vote for the type of person you wish to become.",
      pageNumber: "Page 3 of 5"
    },
    {
      tabTitle: "Ch. 3 The Loop",
      chapterHeader: "CHAPTER 3: THE 4-STEP NEUROLOGICAL HABIT LOOP",
      title: "Cue, Craving, Response, and Reward",
      subtitle: "The Science of How the Brain Learns Any Behavior",
      dropCap: "T",
      leadText: "he habit loop is the engine of human behavior. Every habit follows the exact same four-step pattern: Cue triggers a Craving, which motivates a Response, which provides a Reward.",
      bodyHtml: `
        <div style="display: flex; gap: 8px; justify-content: space-between; margin: 16px 0; font-family: sans-serif; flex-wrap: wrap;">
          <div style="flex:1; min-width: 100px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px; padding:10px; text-align:center;">
            <div style="font-weight:800; color:#2563eb; font-size:12px;">1. CUE</div>
            <div style="font-size:11px; color:#64748b; margin-top:2px;">Phone vibrates</div>
          </div>
          <div style="flex:1; min-width: 100px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px; padding:10px; text-align:center;">
            <div style="font-weight:800; color:#2563eb; font-size:12px;">2. CRAVING</div>
            <div style="font-size:11px; color:#64748b; margin-top:2px;">Want dopamine</div>
          </div>
          <div style="flex:1; min-width: 100px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px; padding:10px; text-align:center;">
            <div style="font-weight:800; color:#2563eb; font-size:12px;">3. RESPONSE</div>
            <div style="font-size:11px; color:#64748b; margin-top:2px;">Check screen</div>
          </div>
          <div style="flex:1; min-width: 100px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px; padding:10px; text-align:center;">
            <div style="font-weight:800; color:#2563eb; font-size:12px;">4. REWARD</div>
            <div style="font-size:11px; color:#64748b; margin-top:2px;">Temporary relief</div>
          </div>
        </div>
      `,
      quote: "Until you make the unconscious conscious, it will direct your life and you will call it fate.",
      pageNumber: "Page 4 of 5"
    },
    {
      tabTitle: "Ch. 13 Two-Minute",
      chapterHeader: "CHAPTER 13: THE TWO-MINUTE RULE",
      title: "How to Stop Procrastinating on Any Big Goal",
      subtitle: "The Master Rule for Starting Any Difficult Task",
      dropCap: "E",
      leadText: "ven when you know you should start small, it’s easy to start too big. When you dream about making a change, excitement inevitably takes over and you end up trying to do too much too soon.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          To counter this tendency, James Clear created <strong>The Two-Minute Rule</strong>, which states: <em>'When you start a new habit, it should take less than two minutes to do.'</em>
        </p>
        <div style="background: #faf5ff; border: 1.5px solid #e9d5ff; border-radius: 8px; padding: 12px 16px; margin: 14px 0; font-family: sans-serif; font-size: 13px; color: #581c87;">
          <strong>Student Ritual Transformations:</strong><br>
          • 'Read 30 pages every night' ➔ becomes <strong>'Read one page'</strong>.<br>
          • 'Study for 3 hours straight' ➔ becomes <strong>'Open my notes and sit at my desk'</strong>.<br>
          • 'Solve 50 math questions' ➔ becomes <strong>'Write down Formula #1'</strong>.
        </div>
      `,
      quote: "Standardize before you optimize. You can't improve a habit that doesn't exist.",
      pageNumber: "Page 5 of 5"
    }
  ],

  "The Alchemist": [
    {
      tabTitle: "Contents",
      chapterHeader: "PROLOGUE & TABLE OF CONTENTS",
      title: "The Alchemist: The Soul of the World & Personal Legend",
      subtitle: "By Paulo Coelho • Over 150 Million Copies Sold Worldwide",
      dropCap: "T",
      leadText: "he boy's name was Santiago. Dusk was falling as the boy arrived with his herd at an abandoned church. The roof had fallen in long ago, and an enormous sycamore had grown on the spot where the sacristy had once stood.",
      bodyHtml: `
        <div style="background: #fffbeb; border: 1.5px solid #fde68a; border-radius: 8px; padding: 14px 18px; margin: 16px 0; font-family: sans-serif; font-size: 13px; color: #78350f;">
          <strong>📖 The Hero's Journey Across Continents:</strong><br>
          • Part One: The Fields of Andalusia &amp; Meeting the King of Salem<br>
          • Part Two: Tangier, The Crystal Merchant &amp; The Great Sahara Desert<br>
          • Part Three: The Al-Fayoum Oasis, The Love of Fatima &amp; The Pyramids of Egypt
        </div>
      `,
      quote: "And, when you want something, all the universe conspires in helping you to achieve it.",
      pageNumber: "Page 1 of 5"
    },
    {
      tabTitle: "Ch. 1 The Dream",
      chapterHeader: "PART ONE: ANDALUSIA",
      title: "The Recurring Dream Beneath the Sycamore Tree",
      subtitle: "Why Dreams Are the Language of God",
      dropCap: "H",
      leadText: "e decided to spend the night there. He saw to it that all the sheep entered through the ruined gate, and then laid some planks across it to prevent the flock from wandering away at night.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          He swept the floor with his jacket and lay down, using the book he had just finished reading as a pillow. He told himself that he would have to start reading thicker books: they lasted longer, and made more comfortable pillows.
        </p>
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          It was still dark when he woke, and, looking up, he could see the stars through the half-destroyed roof. For the second time in his life, he had dreamed that a child took his hands and transported him to the Egyptian Pyramids, pointing out a hidden treasure.
        </p>
      `,
      quote: "It's the possibility of having a dream come true that makes life interesting.",
      pageNumber: "Page 2 of 5"
    },
    {
      tabTitle: "Ch. 2 King of Salem",
      chapterHeader: "PART ONE: TARIFA PLAZA",
      title: "Melchizedek & The World's Greatest Lie",
      subtitle: "Discovering Your Personal Legend",
      dropCap: "A",
      leadText: "n old man approached Santiago in the plaza of Tarifa. 'What is the world's greatest lie?' the boy asked, completely taken aback.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          'It’s this,' the old man replied. 'That at a certain point in our lives, we lose control of what’s happening to us, and our lives become controlled by fate. That’s the world’s greatest lie. Everyone, when they are young, knows what their Personal Legend is.'
        </p>
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          'At that point in their lives, everything is clear and everything is possible. They are not afraid to dream, and to yearn for everything they would like to see happen to them in their lives.'
        </p>
      `,
      quote: "There is one great truth on this planet: whoever you are, or whatever it is you do, when you really want something, it's because that desire originated in the soul of the universe.",
      pageNumber: "Page 3 of 5"
    },
    {
      tabTitle: "Ch. 3 The Merchant",
      chapterHeader: "PART TWO: TANGIER",
      title: "The Crystal Merchant & The Fear of Achieving Dreams",
      subtitle: "Why Some People Prefer the Dream Over Reality",
      dropCap: "T",
      leadText: "he boy worked for the crystal merchant for nearly a year. He cleaned every piece of glass until the shop sparkled with refracted sunlight, attracting wealthy merchants from across the Mediterranean.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          One evening, the boy asked the merchant why he never made his pilgrimage to Mecca, the fifth pillar of his faith. The merchant smiled sadly and said:
        </p>
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          <em>'I’m afraid that if my dream is realized, I’ll have no reason to go on living. I prefer to just dream about Mecca. I’m afraid that it would all be a huge disappointment, so I prefer just to dream.'</em>
        </p>
      `,
      quote: "There is only one thing that makes a dream impossible to achieve: the fear of failure.",
      pageNumber: "Page 4 of 5"
    },
    {
      tabTitle: "Ch. 4 The Oasis",
      chapterHeader: "PART TWO: THE SAHARA OASIS",
      title: "Meeting Fatima & The Master Alchemist",
      subtitle: "Love and the Soul of the World",
      dropCap: "A",
      leadText: "t the well of Al-Fayoum, Santiago saw a girl with dark eyes and lips between laughter and silence. When he saw her eyes, he felt that he had learned the purest part of the Language that all the world spoke.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          In that moment, it seemed to him that time stood still, and the Soul of the World surged within him. Her name was Fatima.
        </p>
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          'You must understand that love never keeps a man from pursuing his Personal Legend,' the Alchemist told him on horseback. 'If he abandons that pursuit, it’s because it wasn’t true love... love that speaks the Language of the World.'
        </p>
      `,
      quote: "One is loved because one is loved. No reason is needed for loving.",
      pageNumber: "Page 5 of 5"
    }
  ],

  "Deep Work": [
    {
      tabTitle: "Contents",
      chapterHeader: "TABLE OF CONTENTS & INTRODUCTION",
      title: "Deep Work: Rules for Focused Success in a Distracted World",
      subtitle: "By Cal Newport • The Ultimate Focus Manual for High Scores",
      dropCap: "D",
      leadText: "eep work is the ability to focus without distraction on a cognitively demanding task. It’s a superpower in our increasingly distracted 21st-century economy.",
      bodyHtml: `
        <div style="background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 14px 18px; margin: 16px 0; font-family: sans-serif; font-size: 13px;">
          <strong style="color: #0f172a; display: block; margin-bottom: 6px;">The 4 Core Rules of Deep Work:</strong>
          <div style="color: #334155; line-height: 1.7;">
            • Rule #1: Work Deeply (Rituals, Routines, and Bimodal Schedules)<br>
            • Rule #2: Embrace Boredom (Rewiring Your Brain Against Instant Gratification)<br>
            • Rule #3: Quit Social Media (The Craftsman Approach to Tool Selection)<br>
            • Rule #4: Drain the Shallows (The Evening Shutdown Ritual)
          </div>
        </div>
      `,
      quote: "If you don't produce, you won't thrive—no matter how skilled or talented you are.",
      pageNumber: "Page 1 of 5"
    },
    {
      tabTitle: "Ch. 1 Hypothesis",
      chapterHeader: "CHAPTER 1: THE DEEP WORK HYPOTHESIS",
      title: "Why Deep Work Is Both Rare and Invaluable",
      subtitle: "The Science of High-Velocity Skill Acquisition",
      dropCap: "T",
      leadText: "o thrive in the modern economy, you must master two core abilities: First, the ability to quickly master hard things. Second, the ability to produce at an elite level, in terms of both quality and speed.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          Both abilities depend on your capacity for deep work. Neurologist Dr. Marcus Raichle demonstrated that intense concentration without distraction triggers oligodendrocytes to wrap layers of myelin around your neural circuits, cementing knowledge permanently into long-term memory.
        </p>
      `,
      quote: "High-Quality Work Produced = (Time Spent) × (Intensity of Focus)",
      pageNumber: "Page 2 of 5"
    },
    {
      tabTitle: "Ch. 2 The Shallows",
      chapterHeader: "CHAPTER 2: DEEP WORK IS RARE",
      title: "The Metric Black Hole & Attention Residue",
      subtitle: "Why Checking Your Phone for 10 Seconds Destroys 25 Minutes of Study",
      dropCap: "W",
      leadText: "hen you switch from Study Task A to checking a notification on Task B, your attention does not immediately follow. A thick residue of your attention remains stuck on the distraction.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          Research by Dr. Sophie Leroy shows that workers who multi-task suffer persistent cognitive deficit. Even glancing at an incoming text for two seconds leaves you operating at half-capacity for up to twenty minutes afterward.
        </p>
      `,
      quote: "Clarity about what matters provides clarity about what does not.",
      pageNumber: "Page 3 of 5"
    },
    {
      tabTitle: "Ch. 3 Four Rules",
      chapterHeader: "CHAPTER 3: RULE #1 — WORK DEEPLY",
      title: "The Grand Gesture & Monastic Study Habits",
      subtitle: "How J.K. Rowling & Bill Gates Execute Deep Work",
      dropCap: "J",
      leadText: "ust as J.K. Rowling checked into The Balmoral luxury hotel in Edinburgh to escape all interruptions while finishing the final Harry Potter novel, you must construct an environment where focus is sacred.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          Willpower is not a character trait—it is a finite muscle that exhausts quickly. If you rely on willpower to resist your smartphone, you will fail. Instead, you must build unbreakable rituals: fixed study hours, isolated study rooms, and zero notifications.
        </p>
      `,
      quote: "Efforts to deepen your focus will struggle if you don’t simultaneously wean your mind from a dependence on distraction.",
      pageNumber: "Page 4 of 5"
    },
    {
      tabTitle: "Ch. 4 Shutdown",
      chapterHeader: "CHAPTER 4: RULE #4 — DRAIN THE SHALLOWS",
      title: "The Evening Shutdown Ritual",
      subtitle: "Why Real Rest Is Mandatory for Deep Focus",
      dropCap: "A",
      leadText: "t the end of your study day, shut down your books and laptop completely. Say the phrase out loud: 'Shutdown Complete.'",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          Never check academic messages or study notes late at night. Your subconscious mind consolidates memory while you sleep. Respecting your rest period is the single greatest determinant of whether tomorrow morning's study session will be powerful or sluggish.
        </p>
      `,
      quote: "Regularly resting your brain improves the quality of your deep work.",
      pageNumber: "Page 5 of 5"
    }
  ],

  "The Kite Runner": [
    {
      tabTitle: "Contents",
      chapterHeader: "TABLE OF CONTENTS & PROLOGUE",
      title: "The Kite Runner: Loyalty, Betrayal, and Redemption",
      subtitle: "By Khaled Hosseini • International Bestseller",
      dropCap: "I",
      leadText: "became what I am today at the age of twelve, on a frigid overcast day in the winter of 1975. I remember the precise moment, crouching behind a crumbling mud wall, peeking into the alley near the frozen creek.",
      bodyHtml: `
        <div style="background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 14px 18px; margin: 16px 0; font-family: sans-serif; font-size: 13px;">
          <strong style="color: #0f172a; display: block; margin-bottom: 6px;">The Chapters of an Unforgettable Story:</strong>
          <div style="color: #334155; line-height: 1.7;">
            • Kabul, 1975: Amir, Hassan, and Baba's Wazir Akbar Khan mansion.<br>
            • The Blue Kite: The tournament that changed everything.<br>
            • Fremont, California: Escape to America and Baba's flea market stall.<br>
            • The Call from Pakistan: Rahim Khan's unforgettable words: <em>'There is a way to be good again.'</em>
          </div>
        </div>
      `,
      quote: "There is a way to be good again.",
      pageNumber: "Page 1 of 5"
    },
    {
      tabTitle: "Ch. 1 Hassan",
      chapterHeader: "CHAPTER 1: KABUL, 1975",
      title: "The Boy with the Chinese Doll Face",
      subtitle: "Hassan and Amir's Childhood in Kabul",
      dropCap: "H",
      leadText: "assan never denied me anything. When I asked him to read a story with me on the hill beneath the pomegranate tree, he sat eagerly with his knees drawn to his chest, listening with unblinking brown eyes.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          We used to chase kites across the rooftops of Kabul. Hassan was by far the greatest kite runner anyone had ever seen. He had an innate sense of where a falling kite would land before anyone else even turned their head.
        </p>
      `,
      quote: "For you, a thousand times over.",
      pageNumber: "Page 2 of 5"
    },
    {
      tabTitle: "Ch. 2 Tournament",
      chapterHeader: "CHAPTER 7: THE BLUE KITE",
      title: "The Winter Kite Tournament of 1975",
      subtitle: "Winning Baba's Love at Too High a Price",
      dropCap: "T",
      leadText: "he streets of Kabul were lined with spectators. The glass string hummed through my numb fingers as my kite sliced through the last opponent's line. The blue kite fluttered free into the icy winter sky.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          Hassan threw his arms around me and screamed: <em>'You won, Amir agha! You won!'</em> Then he sprinted off into the crowded alleys to run that final prized trophy for me, calling out over his shoulder: <em>'For you, a thousand times over!'</em>
        </p>
      `,
      quote: "A boy who won't stand up for himself becomes a man who can't stand up to anything.",
      pageNumber: "Page 3 of 5"
    },
    {
      tabTitle: "Ch. 3 Baba's Sin",
      chapterHeader: "CHAPTER 10: FREMONT, CALIFORNIA",
      title: "The Flea Market & Baba's Pride",
      subtitle: "Starting Over from Nothing in America",
      dropCap: "I",
      leadText: "n America, Baba worked long exhausting hours at a gas station, his fingernails permanently stained with grease. But on Sunday mornings, we loaded his old Volkswagen bus and set up our stall at the San Jose flea market.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          It was there that I realized Baba had never stopped being a king, even in blue overalls. America was a river where you could wash your sins away—or so I desperately hoped.
        </p>
      `,
      quote: "There is only one sin, only one. And that is theft. Every other sin is a variation of theft.",
      pageNumber: "Page 4 of 5"
    },
    {
      tabTitle: "Ch. 4 Redemption",
      chapterHeader: "CHAPTER 25: REDEMPTION",
      title: "Running the Kite for Sohrab",
      subtitle: "The Healing Power of Standing Up for Others",
      dropCap: "T",
      leadText: "wenty-six years later, under a clear California sky in a park packed with Afghan families, I bought a kite and held it out to Hassan's son, Sohrab.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          When our kite cut down the opponent's string, I looked at Sohrab. A tiny, faint smile touched the corner of his lips. I turned to run the kite for him and yelled the words that had lived in my soul for thirty years: <em>'For you, a thousand times over!'</em>
        </p>
      `,
      quote: "It may be unfair, but what happens in a few days, sometimes even a single day, can change the course of a whole lifetime.",
      pageNumber: "Page 5 of 5"
    }
  ],

  "Wings of Fire": [
    {
      tabTitle: "Contents",
      chapterHeader: "TABLE OF CONTENTS & PREFACE",
      title: "Wings of Fire: An Autobiography of Dr. A.P.J. Abdul Kalam",
      subtitle: "From a Humble Island Boy to the Missile Man of India",
      dropCap: "T",
      leadText: "his is the story of Kalam, who began his life selling newspapers in Rameswaram and went on to lead India's space program, test the Pokhran nuclear deterrent, and become the beloved President of India.",
      bodyHtml: `
        <div style="background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 14px 18px; margin: 16px 0; font-family: sans-serif; font-size: 13px;">
          <strong style="color: #0f172a; display: block; margin-bottom: 6px;">The 4 Major Sections of Dr. Kalam's Journey:</strong>
          <div style="color: #334155; line-height: 1.7;">
            • Orientation (1931–1963): Rameswaram, MIT Chennai, and early aeronautical training.<br>
            • Creation (1963–1980): The SLV-3 satellite launch vehicle at Thumba &amp; Sriharikota.<br>
            • Propitiation (1981–1991): The Integrated Guided Missile Development Program (Prithvi, Agni).<br>
            • Contemplation: Lessons on leadership, overcoming failure, and igniting student minds.
          </div>
        </div>
      `,
      quote: "Dream is not that which you see while sleeping, it is something that does not let you sleep.",
      pageNumber: "Page 1 of 5"
    },
    {
      tabTitle: "Ch. 1 Rameswaram",
      chapterHeader: "CHAPTER 1: ORIENTATION",
      title: "The Tamarind Seeds & The Island of Rameswaram",
      subtitle: "Childhood Lessons in Hard Work and Inter-Faith Brotherhood",
      dropCap: "I",
      leadText: "was born into a middle-class Tamil family in the island town of Rameswaram in the erstwhile Madras State. My father, Jainulabdeen, had neither much formal education nor much wealth; despite these disadvantages, he possessed great innate wisdom.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          During World War II, I collected tamarind seeds and sold them to a provision shop on Mosque Street for one anna. My cousin Samsuddin distributed newspapers, and when the train did not stop at Rameswaram station, bundles of papers were thrown out onto the moving tracks. I helped catch them, earning my very first wages.
        </p>
      `,
      quote: "Man needs difficulties because to enjoy the success he needs them.",
      pageNumber: "Page 2 of 5"
    },
    {
      tabTitle: "Ch. 2 SLV-3 Launch",
      chapterHeader: "CHAPTER 4: CREATION",
      title: "The SLV-3 Satellite Launch & Overcoming Crash",
      subtitle: "How Prof. Satish Dhawan Taught Leadership in Failure",
      dropCap: "O",
      leadText: "n 10 August 1979, SLV-3 was ready on the launch pad at Sriharikota. Hundreds of scientists watched with baited breath. At T-minus 315 seconds, the computer took over.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          Shortly after liftoff, a leak in the second stage caused the rocket to plunge into the Bay of Bengal. It was a heart-wrenching failure. But our chairman, Prof. Satish Dhawan, stepped up to the press conference, took all the blame upon himself, and told reporters: <em>'We will succeed next year.'</em>
        </p>
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          When SLV-3 succeeded gloriously in July 1980 putting Rohini into orbit, Dhawan sent me to address the press. That was the greatest lesson in leadership: absorb failure, share success.
        </p>
      `,
      quote: "Don't take rest after your first victory because if you fail in second, more lips are waiting to say that your first victory was just luck.",
      pageNumber: "Page 3 of 5"
    },
    {
      tabTitle: "Ch. 3 Agni Missile",
      chapterHeader: "CHAPTER 8: PROPITIATION",
      title: "The Flight of Agni: Fire of Self-Reliance",
      subtitle: "Chandipur-on-Sea, 22 May 1989",
      dropCap: "A",
      leadText: "t 0710 hours on 22 May 1989, Agni took off from Chandipur. It was a textbook flight. All guidance parameters were achieved with pinpoint accuracy.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          Western superpowers had placed immense embargoes on India's technology. But our indigenous team proved that India could never be intimidated or held hostage. Self-reliance is not merely a slogan; it is the fundamental currency of national sovereignty.
        </p>
      `,
      quote: "All of us do not have equal talent. But, all of us have an equal opportunity to develop our talents.",
      pageNumber: "Page 4 of 5"
    },
    {
      tabTitle: "Ch. 4 Student Vision",
      chapterHeader: "CHAPTER 12: CONTEMPLATION",
      title: "Dr. Kalam's Call to Every Kashmiri & Indian Student",
      subtitle: "Igniting the Minds of the Next Generation",
      dropCap: "M",
      leadText: "y message, especially to young people is to have courage to think differently, courage to invent, to travel the unexplored path, courage to discover the impossible and to conquer the problems and succeed.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          The ignited mind of the youth is the most powerful resource on earth, under the earth, and above the earth. Never let anyone convince you that your humble background limits the heights you can soar.
        </p>
      `,
      quote: "If you want to shine like a sun, first burn like a sun.",
      pageNumber: "Page 5 of 5"
    }
  ],

  "default": [
    {
      tabTitle: "Contents",
      chapterHeader: "SYLLABUS BLUEPRINT & MODEL PREVIEW",
      title: "Official Student Edition: Overview & Key Highlights",
      subtitle: "JK Study Hub Verified Student Print",
      dropCap: "T",
      leadText: "his student edition is formatted with crystal-clear 70 GSM cream paper, robust spine binding, and high-definition typeface designed specifically for long study sessions without eye fatigue.",
      bodyHtml: `
        <div style="background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 14px 18px; margin: 16px 0; font-family: sans-serif;">
          <strong style="color: #0f172a; font-size: 13.5px;">✓ What's Included in This Volume:</strong>
          <ul style="margin: 8px 0 0 18px; padding: 0; font-size: 12.5px; color: #334155; line-height: 1.7;">
            <li>Full unabridged text with updated chapter explanations.</li>
            <li>High-yield student notes and key concept summaries.</li>
            <li>Crisp high-contrast typeface on anti-glare paper.</li>
            <li>Doorstep delivery with Cash on Delivery across Kashmir.</li>
          </ul>
        </div>
      `,
      quote: "Quality study material is the foundation of high-scoring academic performance.",
      pageNumber: "Page 1 of 5"
    },
    {
      tabTitle: "Chapter 1",
      chapterHeader: "CORE STUDY MATERIAL: MODULE 1",
      title: "Foundations & Fundamental Principles",
      subtitle: "High-Yield Notes for University & Board Exams",
      dropCap: "E",
      leadText: "very great subject is built upon fundamental first principles. Mastering these basics guarantees effortless retention and high marks in objective and long-answer questions.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          This chapter breaks down core definitions, provides step-by-step model explanations, and contrasts key concepts using verified memory charts.
        </p>
      `,
      quote: "Mastery of basics is the secret weapon of academic toppers.",
      pageNumber: "Page 2 of 5"
    },
    {
      tabTitle: "Chapter 2",
      chapterHeader: "CORE STUDY MATERIAL: MODULE 2",
      title: "Advanced Theory & Exam Application",
      subtitle: "Analysis of High-Frequency Exam Problems",
      dropCap: "T",
      leadText: "heory without practice is incomplete. Here we examine practical case studies and application problems that examiners repeat across annual papers.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          Key formulae and principles are derived cleanly with margin annotations to prevent common exam mistakes.
        </p>
      `,
      quote: "Practice does not make perfect; perfect practice makes perfect.",
      pageNumber: "Page 3 of 5"
    },
    {
      tabTitle: "Chapter 3",
      chapterHeader: "EXAM SOLVER: MODULE 3",
      title: "Model Questions & Expert Marking Schemes",
      subtitle: "How to Structure Full-Mark Answers",
      dropCap: "W",
      leadText: "riting the right answer is only half the battle; presenting it according to the examiner's marking criteria is what earns distinction marks.",
      bodyHtml: `
        <p style="font-size: 14.5px; text-indent: 1.5em; line-height: 1.8;">
          Review the included bulleted model answers and diagrams for instant visual recall under examination hall pressure.
        </p>
      `,
      quote: "Clear presentation converts knowledge into top ranks.",
      pageNumber: "Page 4 of 5"
    },
    {
      tabTitle: "Print Quality",
      chapterHeader: "VERIFIED KASHMIR DISPATCH SAMPLE",
      title: "Paper, Binding & Doorstep Delivery Specs",
      subtitle: "100% Student Satisfaction Guarantee",
      dropCap: "A",
      leadText: "ll books dispatched from JK Study Hub are individually inspected for pristine binding, zero misprints, and dark high-contrast ink.",
      bodyHtml: `
        <div style="background:#ecfdf5; border:1.5px solid #a7f3d0; border-radius:8px; padding:12px 16px; margin:14px 0; font-family:sans-serif; color:#065f46; font-size:13px;">
          ✓ Express dispatch within 24 hours across Srinagar, Baramulla, Anantnag, Pulwama, Sopore, and all Kashmir districts.<br>
          ✓ Full Cash on Delivery available at your doorstep.
        </div>
      `,
      quote: "Trusted by thousands of Kashmiri college and university students.",
      pageNumber: "Page 5 of 5"
    }
  ]
};

function getBookPriceByName(name) {
  try {
    const overrides = JSON.parse(localStorage.getItem('jk_custom_prices') || '{}');
    if (overrides && overrides[name]) return Number(overrides[name]);
  } catch(e) {}
  if (typeof PRODUCT_CATALOG !== 'undefined' && PRODUCT_CATALOG[name] && PRODUCT_CATALOG[name].price) {
    return PRODUCT_CATALOG[name].price;
  }
  if (typeof BOOKS_DATA !== 'undefined' && BOOKS_DATA[name] && BOOKS_DATA[name].price) {
    return BOOKS_DATA[name].price;
  }
  const pricingMap = {
    "Atomic Habits": 249,
    "The Psychology of Money": 220,
    "Deep Work": 239,
    "The Alchemist": 179,
    "The Kite Runner": 260,
    "A Thousand Splendid Suns": 260,
    "Secrets of Divine Love": 299,
    "Reclaim Your Heart": 250,
    "Wings of Fire": 199,
    "Lucent's General Knowledge": 250,
    "Wren & Martin English Grammar": 290
  };
  return pricingMap[name] || 249;
}

function openSamplePreviewModal(bookName) {
  const modal = document.getElementById('samplePreviewModal');
  const titleEl = document.getElementById('samplePreviewBookTitle');
  if (!modal) return;

  const resolvedName = bookName || (currentModalBook ? currentModalBook.name : 'The Psychology of Money');
  currentPreviewBookTitle = resolvedName;
  currentPreviewPageIndex = 0;
  currentPreviewMode = 'reader';

  if (titleEl) {
    titleEl.innerText = `${currentPreviewBookTitle} — Free Look Inside`;
  }

  // Prevent background scrolling while modal is open
  document.body.style.overflow = 'hidden';

  renderSamplePreviewPage();
  modal.style.display = 'flex';

  if (window.JKAnalytics) {
    JKAnalytics.trackClick(resolvedName, 'Look Inside Preview', 'Preview');
    JKAnalytics.trackDownload(`${resolvedName} (Sample Chapters)`, 'Book Sample', '');
  }
}

function closeSamplePreviewModal() {
  const modal = document.getElementById('samplePreviewModal');
  if (modal) modal.style.display = 'none';
  document.body.style.overflow = '';
}

function setSamplePreviewPage(index) {
  currentPreviewPageIndex = index;
  renderSamplePreviewPage();
}

function flipSamplePage(direction) {
  const previews = COMPREHENSIVE_BOOK_PREVIEWS[currentPreviewBookTitle] || COMPREHENSIVE_BOOK_PREVIEWS['default'];
  const nextIdx = currentPreviewPageIndex + direction;
  if (nextIdx >= 0 && nextIdx < previews.length) {
    currentPreviewPageIndex = nextIdx;
    renderSamplePreviewPage();
  }
}

function togglePreviewMode(mode) {
  currentPreviewMode = mode;
  renderSamplePreviewPage();
}

function orderCurrentPreviewBookCOD() {
  const bookName = currentPreviewBookTitle || 'The Psychology of Money';
  const price = getBookPriceByName(bookName);
  closeSamplePreviewModal();
  openCheckout(bookName, price, 'physical', 'books');
}

function renderSamplePreviewPage() {
  const pagesContainer = document.getElementById('samplePreviewPagesContainer');
  if (!pagesContainer) return;

  const previews = COMPREHENSIVE_BOOK_PREVIEWS[currentPreviewBookTitle] || COMPREHENSIVE_BOOK_PREVIEWS['default'];
  const totalPages = previews.length;
  const page = previews[currentPreviewPageIndex] || previews[0];
  const photos = BOOK_INTERNAL_PHOTOS[currentPreviewBookTitle] || [
    { url: "images/books/psychology-of-money-3.webp", caption: "Original Interior Print Quality & Cream Paper (70 GSM)" },
    { url: "images/books/psychology-of-money-2.webp", caption: "Spine & Perfect Thermal Binding" },
    { url: "images/books/psychology-of-money-1.webp", caption: "Front Cover Paperback Edition" },
    { url: "images/books/psychology-of-money-4.webp", caption: "Back Cover with ISBN & Dimensions" }
  ];

  const price = getBookPriceByName(currentPreviewBookTitle);

  // Top Mode Switcher: Reader vs Real Photos
  let modeSwitcherHtml = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; gap:8px; flex-wrap:wrap;">
      <div style="display:inline-flex; background:#e2e8f0; padding:3px; border-radius:24px;">
        <button type="button" onclick="togglePreviewMode('reader')" style="border:none; padding:6px 14px; border-radius:20px; font-size:12px; font-weight:700; cursor:pointer; background:${currentPreviewMode === 'reader' ? '#1e3a8a; color:white; box-shadow:0 2px 6px rgba(0,0,0,0.15);' : 'transparent; color:#475569;'}">
          📖 Read Chapter Pages (1–5)
        </button>
        <button type="button" onclick="togglePreviewMode('photos')" style="border:none; padding:6px 14px; border-radius:20px; font-size:12px; font-weight:700; cursor:pointer; background:${currentPreviewMode === 'photos' ? '#1e3a8a; color:white; box-shadow:0 2px 6px rgba(0,0,0,0.15);' : 'transparent; color:#475569;'}">
          📸 Physical Open Book Photos (${photos.length})
        </button>
      </div>
      <div style="font-size:12px; font-weight:800; color:#166534; background:#dcfce7; padding:4px 10px; border-radius:12px;">
        ₹${price} • Cash on Delivery
      </div>
    </div>
  `;

  if (currentPreviewMode === 'photos') {
    // RENDER PHYSICAL BOOK & OPEN PAGE PHOTOS VIEW
    let photosHtml = `
      ${modeSwitcherHtml}
      <div style="background:white; border-radius:12px; padding:16px; border:1px solid #e2e8f0;">
        <div style="font-size:13px; font-weight:700; color:#0f172a; margin-bottom:12px; display:flex; align-items:center; gap:6px;">
          <i class="fa-solid fa-camera" style="color:#2563eb;"></i> Genuine Physical Copy Photography (${safeEscape(currentPreviewBookTitle)})
        </div>
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap:14px;">
    `;
    photos.forEach((ph, idx) => {
      photosHtml += `
        <div style="background:#f8fafc; border:1.5px solid #e2e8f0; border-radius:10px; overflow:hidden; display:flex; flex-direction:column; box-shadow:0 4px 12px rgba(0,0,0,0.04);">
          <div style="height:240px; background:#f1f5f9; display:flex; align-items:center; justify-content:center; overflow:hidden; position:relative; cursor:pointer;" onclick="window.open('${ph.url}', '_blank')">
            <img src="${ph.url}" alt="${safeEscape(ph.caption)}" style="max-height:100%; max-width:100%; object-fit:contain; transition:transform 0.3s ease;" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
            <span style="position:absolute; top:8px; right:8px; background:rgba(0,0,0,0.6); color:white; font-size:11px; padding:2px 8px; border-radius:4px;"><i class="fa-solid fa-expand"></i> Tap to Zoom</span>
          </div>
          <div style="padding:10px 12px; font-size:12px; font-weight:600; color:#334155; line-height:1.4;">
            ${safeEscape(ph.caption)}
          </div>
        </div>
      `;
    });
    photosHtml += `
        </div>
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:16px; flex-wrap:wrap; gap:10px;">
        <button type="button" onclick="togglePreviewMode('reader')" class="preview-nav-btn">
          &larr; Switch to Reading Chapters
        </button>
        <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
          <button type="button" onclick="orderBookViaWhatsApp('${safeEscape(currentPreviewBookTitle)}', ${price})" class="btn-whatsapp-direct" style="padding:8px 14px;">
            <i class="fa-brands fa-whatsapp"></i> WhatsApp Order
          </button>
          <button type="button" onclick="orderCurrentPreviewBookCOD()" class="yellow-btn" style="width:auto; padding:8px 18px; background:#2563eb; color:white; font-size:13px; font-weight:700;">
            ⚡ Order Full Paperback (COD ₹${price}) &rarr;
          </button>
        </div>
      </div>
    `;
    pagesContainer.innerHTML = photosHtml;
    return;
  }

  // Build Top Filmstrip Tabs for Reader
  let tabsHtml = '<div class="preview-tabs-filmstrip">';
  previews.forEach((p, idx) => {
    const isActive = idx === currentPreviewPageIndex;
    tabsHtml += `
      <button type="button" class="preview-filmstrip-tab ${isActive ? 'active' : ''}" onclick="setSamplePreviewPage(${idx})">
        ${p.tabTitle || ('Page ' + (idx + 1))}
      </button>
    `;
  });
  tabsHtml += '</div>';

  pagesContainer.innerHTML = `
    ${modeSwitcherHtml}
    ${tabsHtml}

    <!-- Authentic Book Page Spread Container -->
    <div class="book-page-sheet">
      <!-- Watermark Background -->
      <div class="book-page-watermark">
        JK STUDY HUB • VERIFIED EXAM MATERIAL
      </div>

      <!-- Book Header / Running Head -->
      <div class="book-page-running-head">
        <span>${safeEscape(page.chapterHeader)}</span>
        <span>JK STUDY HUB</span>
      </div>

      <div style="text-align: center; margin-bottom: 20px;">
        <h2 style="font-size: 21px; font-family: 'Outfit', serif; font-weight: 800; color: #0c0a09; margin: 4px 0;">
          ${safeEscape(page.title)}
        </h2>
        <div style="font-size: 12px; font-style: italic; color: #57534e;">
          ${safeEscape(page.subtitle)}
        </div>
      </div>

      <!-- Lead paragraph with Drop Cap -->
      <p class="book-page-lead-para">
        <span class="book-page-dropcap">${safeEscape(page.dropCap || '')}</span>${safeEscape(page.leadText)}
      </p>

      ${page.bodyHtml || ''}

      ${page.quote ? `
        <div class="book-page-quote-box">
          "${safeEscape(page.quote)}"
        </div>
      ` : ''}

      <!-- Page Footer -->
      <div class="book-page-footer">
        <div style="font-size: 11.5px; color: #166534; font-weight: 700;">
          Sample pages are illustrative; confirm product specifications on the listing.
        </div>
        <div style="font-weight: 800; color: #78716c;">
          — ${safeEscape(page.pageNumber)} —
        </div>
      </div>
    </div>

    <!-- Navigation & Bottom Quick Buy Actions -->
    <div style="display:flex; justify-content:space-between; align-items:center; margin-top:16px; flex-wrap:wrap; gap:10px;">
      <div style="display:flex; gap:8px;">
        <button type="button" onclick="flipSamplePage(-1)" class="preview-nav-btn" ${currentPreviewPageIndex === 0 ? 'disabled style="opacity:0.35;"' : ''}>
          &larr; Prev Page
        </button>
        <button type="button" onclick="flipSamplePage(1)" class="preview-nav-btn" ${currentPreviewPageIndex >= totalPages - 1 ? 'disabled style="opacity:0.35;"' : ''}>
          Next Page &rarr;
        </button>
      </div>

      <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
        <button type="button" onclick="orderBookViaWhatsApp('${safeEscape(currentPreviewBookTitle)}', ${price})" class="btn-whatsapp-direct" style="padding:8px 14px;">
          <i class="fa-brands fa-whatsapp"></i> WhatsApp Order
        </button>
        <button type="button" onclick="orderCurrentPreviewBookCOD()" class="yellow-btn" style="width:auto; padding:8px 18px; background:#2563eb; color:white; font-size:13px; font-weight:700;">
          ⚡ Order Full Book (COD ₹${price}) &rarr;
        </button>
      </div>
    </div>
  `;
}


// =========================================================================
// 1-CLICK "ORDER ON WHATSAPP" DIRECT ENGINE
// =========================================================================
function orderViaWhatsApp(productName, price, category) {
  const effectivePrice = getCustomPrice(productName, price);
  const pin = localStorage.getItem('jk_delivery_pincode') || '193121';
  const info = (typeof getKashmirPincodeInfo === 'function' ? getKashmirPincodeInfo(pin) : null) || { district: 'Pattan / Baramulla, Kashmir' };
  const msg = [
    'Hi JK Study Hub! I would like to ask about ordering this product.',
    '',
    `Product: ${productName}`,
    `Item price: ₹${effectivePrice}`,
    `Destination: ${info.district || 'Pattan / Baramulla'} (PIN: ${pin})`,
    'Please confirm delivery availability, charges, current offers and payment options before I place the order.'
  ].join('\n');

  window.open(`https://wa.me/919622605714?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
}

function orderBookViaWhatsApp(bookName, price) {
  orderViaWhatsApp(bookName, price, 'books');
}

function orderCurrentBookViaWhatsApp() {
  if (!currentModalBook) return;
  orderBookViaWhatsApp(currentModalBook.name, currentModalBook.price);
}

function openBookDetailsModal(bookName) {
  const currentProduct = new URLSearchParams(window.location.search).get('product');
  if (!document.documentElement.classList.contains('product-page-active') || currentProduct !== bookName) {
    try {
      if (!document.documentElement.classList.contains('product-page-active')) {
        sessionStorage.setItem('jk_product_return_url', `${location.pathname}${location.search}${location.hash}`);
      }
    } catch (error) {
      console.error('Unable to save the store location before opening product details:', error);
    }
    history.pushState({ jkStoreRoute: 'product' }, '', `store.html?product=${encodeURIComponent(bookName)}`);
    document.documentElement.classList.add('product-page-active');
    document.documentElement.classList.remove('checkout-page-active');
    window._jkProductPageStarted = true;
  }

  const rawBook = BOOK_CATALOG_DATA.find(b => b.name === bookName) || (PRODUCT_CATALOG[bookName] ? { name: bookName, ...PRODUCT_CATALOG[bookName] } : null);
  if (!rawBook) {
    console.error(`Unable to find product details for "${bookName}".`);
    window.location.replace('store.html');
    return;
  }
  const effectivePrice = getCustomPrice(rawBook.name, rawBook.price);
  const effectiveMrp = getCustomMrp(rawBook.name, rawBook.mrp || Math.round(effectivePrice * 1.8));
  const book = { ...rawBook, price: effectivePrice, mrp: effectiveMrp };
  currentModalBook = book;
  currentModalImages = book.allImages || book.images || [book.image];
  currentModalIndex = 0;

  const modal = document.getElementById('bookDetailsModal');
  if (!modal) return;

  document.getElementById('modalBookTitle').innerText = book.name;
  document.title = `${book.name} | JK Study Hub`;
  document.getElementById('modalBookAuthor').innerText = book.author ? 'By ' + book.author : 'Product details';
  document.getElementById('modalBookPrice').innerText = '₹' + effectivePrice;
  document.getElementById('modalBookMrp').innerText = '₹' + effectiveMrp;
  const descEl = document.getElementById('modalBookDesc');
  const descWrap = document.getElementById('modalBookDescWrap');
  const cleanDesc = (book.desc || book.description || '').trim();
  if (descEl) descEl.innerText = cleanDesc;
  if (descWrap) descWrap.style.display = cleanDesc ? 'block' : 'none';
  const lookInsideBtn = document.getElementById('modalLookInsideBtn');
  if (lookInsideBtn) {
    const hasPreview = typeof COMPREHENSIVE_BOOK_PREVIEWS !== 'undefined' && Boolean(COMPREHENSIVE_BOOK_PREVIEWS[book.name || book.title]);
    lookInsideBtn.style.display = hasPreview ? 'inline-flex' : 'none';
  }
  const editionEl = document.getElementById('modalBookEdition');
  const contentsEl = document.getElementById('modalBookContents');
  if (editionEl) editionEl.textContent = book.edition || book.condition || 'Not specified in the listing. Contact us to confirm before ordering.';
  if (contentsEl) contentsEl.textContent = book.contents || book.includedItems || 'Not specified in the listing. Contact us to confirm before ordering.';
  
  const discount = Math.max(0, Math.round(((effectiveMrp - effectivePrice) / effectiveMrp) * 100));
  document.getElementById('modalBookDiscount').innerText = discount + '% OFF';

  // Render Specs
  const specs = book.specs || {
    length: book.length || 'Not specified',
    width: book.width || 'Not specified',
    thickness: book.thickness || 'Not specified',
    pages: book.pages || 'Not specified',
    paper: book.paper || 'Not specified'
  };

  if (document.getElementById('specLength')) document.getElementById('specLength').innerText = specs.length || '';
  if (document.getElementById('specWidth')) document.getElementById('specWidth').innerText = specs.width || '';
  if (document.getElementById('specThickness')) document.getElementById('specThickness').innerText = specs.thickness || '';
  if (document.getElementById('specPages')) document.getElementById('specPages').innerText = specs.pages || '';
  if (document.getElementById('specPaper')) document.getElementById('specPaper').innerText = specs.paper || '';

  // Render Thumbnails
  const thumbContainer = document.getElementById('modalThumbnails');
  if (thumbContainer) {
    let tHtml = '';
    currentModalImages.forEach((img, idx) => {
      const isDim = (idx === currentModalImages.length - 1);
      tHtml += `
        <div class="modal-thumb ${idx === 0 ? 'active' : ''}" onclick="setModalPhoto(${idx})">
          <img src="${img}" alt="Preview ${idx+1}">
          ${isDim ? '<span class="thumb-dim-badge">Specs</span>' : ''}
        </div>
      `;
    });
    thumbContainer.innerHTML = tHtml;
  }

  // Set Main Photo
  setModalPhoto(0);

  // Setup Actions
  const buyBtn = document.getElementById('modalBuyBtn');
  if (buyBtn) {
    buyBtn.onclick = () => {
      openCheckout(book.name, effectivePrice, 'physical', book.category || 'books');
    };
  }
  const cartBtn = document.getElementById('modalCartBtn');
  if (cartBtn) {
    cartBtn.onclick = () => {
      addToCart(book.name, effectivePrice, 'physical', book.category || 'books');
    };
  }

  // Update Live Delivery Estimator in Modal with saved pincode
  const savedPin = localStorage.getItem('jk_delivery_pincode') || '193121';
  const pinInput = document.getElementById('modalPincodeInput');
  if (pinInput) pinInput.value = savedPin;
  applyModalPincodeCheck(savedPin);

  // Render Frequently Bought Together (Bundle & Save)
  renderFrequentlyBoughtTogether(book.name);

  // Render Related Products (same category/class)
  if (typeof renderRelatedProducts === 'function') {
    renderRelatedProducts(book);
  }

  modal.classList.add('active');
  modal.scrollTop = 0;
  const detailsCard = modal.querySelector('.book-details-card');
  if (detailsCard) detailsCard.scrollTop = 0;
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function closeBookDetailsModal() {
  if (document.documentElement.classList.contains('product-page-active')) {
    try {
      sessionStorage.removeItem('jk_product_return_url');
    } catch (error) {
      console.error('Unable to clear the product page state:', error);
    }
    if (history.state && history.state.jkStoreRoute === 'product') {
      history.back();
    } else {
      history.replaceState({}, '', 'store.html');
      syncStoreRouteFromLocation();
    }
    return;
  }

  const modal = document.getElementById('bookDetailsModal');
  if (modal) modal.classList.remove('active');
}



function orderDirectlyViaWhatsApp() {
  const nameInput = document.getElementById('orderName');
  const phoneInput = document.getElementById('orderPhone');
  const citySelect = document.getElementById('orderCity');
  const addrInput = document.getElementById('orderAddress');
  const pinInput = document.getElementById('orderPin');

  const name = nameInput ? nameInput.value.trim() : '';
  const phone = phoneInput ? phoneInput.value.trim() : '';
  const city = getCleanCheckoutTownLabel(citySelect ? citySelect.value : 'Pattan', pinInput ? pinInput.value.trim() : '');
  const pin = pinInput ? pinInput.value.trim() : '';
  const addr = getComposedCheckoutAddressLine();
  const addrType = document.getElementById('orderAddressType')?.value || 'Home';
  const altPhone = (document.getElementById('orderAltPhone')?.value || '').trim();
  const prod = currentCheckoutProduct || 'Study Books / Notes';
  if (!/^\d{6}$/.test(pin)) {
    alert('Please enter a valid 6-digit PIN code before requesting an order total.');
    if (pinInput) pinInput.focus();
    return;
  }

  const deliveryInfo = getCheckoutDeliveryInfo();
  const itemPrice = Number(currentCheckoutPrice) || 0;
  const autoDiscount = itemPrice >= JK_MEGA_OFFER_THRESHOLD ? JK_MEGA_OFFER_DISCOUNT : 0;
  const repeatDiscount = Number(activeRepeatDiscountAmount) || 0;
  const discount = autoDiscount + repeatDiscount;
  const finalItemPrice = Math.max(0, itemPrice - discount);
  const platformFee = 5;
  const codFee = Number(deliveryInfo.codFee) || 0;
  const total = finalItemPrice + deliveryInfo.fee + platformFee + codFee;
  const msg = [
    'Hi JK Study Hub! Please confirm this Cash on Delivery order total.',
    '',
    `Product: ${prod}`,
    `Item price: ₹${itemPrice}`,
    `Discount: -₹${discount}`,
    `Delivery: ₹${deliveryInfo.fee} (${deliveryInfo.districtName})`,
    `Platform fee: ₹${platformFee}`,
    `COD fee: ₹${codFee}`,
    `Estimated total: ₹${total}`,
    '',
    `Name: ${name || 'Student'}`,
    `Phone: ${phone || 'N/A'}${altPhone ? ' (Alt: ' + altPhone + ')' : ''}`,
    `PIN: ${pin}`,
    `Address (${addrType}): ${addr ? addr + ', ' + city : city}`,
    '',
    'Please confirm availability and the final amount before dispatch.'
  ].join('\n');

  const url = `https://api.whatsapp.com/send?phone=919622605714&text=${encodeURIComponent(msg)}`;
  const win = window.open(url, '_blank');
  if (!win || win.closed || typeof win.closed === 'undefined') {
    window.location.href = url;
  }
}

function renderRelatedProducts(currentBook) {
  const section = document.getElementById('modalRelatedProductsSection');
  const grid = document.getElementById('modalRelatedProductsGrid');
  if (!section || !grid || !currentBook) return;

  const currentName = String(currentBook.name || '').trim().toLowerCase();
  const currentCat = String(currentBook.category || '').trim().toLowerCase();
  const classMatch = currentName.match(/\b(10th|11th|12th|9th|8th)\b/i);
  const currentClass = classMatch ? classMatch[1].toLowerCase() : '';

  const pool = [];
  const seen = new Set();

  if (typeof PRODUCT_CATALOG !== 'undefined') {
    Object.keys(PRODUCT_CATALOG).forEach(key => {
      const item = PRODUCT_CATALOG[key];
      if (!item || (typeof isDeletedCatalogProduct === 'function' && isDeletedCatalogProduct(item))) return;
      const norm = String(item.name || key).trim().toLowerCase();
      if (!norm || norm === currentName || seen.has(norm)) return;
      seen.add(norm);
      pool.push({
        name: item.name || key,
        price: Number(item.price) || 0,
        mrp: Number(item.mrp) || 0,
        category: String(item.category || '').toLowerCase(),
        image: (Array.isArray(item.images) && item.images[0]) || item.image || 'images/icon.svg'
      });
    });
  }

  if (typeof CUSTOM_PRODUCTS !== 'undefined' && Array.isArray(CUSTOM_PRODUCTS)) {
    CUSTOM_PRODUCTS.forEach(item => {
      if (!item || (typeof isDeletedCatalogProduct === 'function' && isDeletedCatalogProduct(item))) return;
      const pName = String(item.name || item.title || '').trim();
      const norm = pName.toLowerCase();
      if (!norm || norm === currentName || seen.has(norm)) return;
      seen.add(norm);
      pool.push({
        name: pName,
        price: Number(item.price) || 0,
        mrp: Number(item.mrp) || 0,
        category: String(item.category || '').toLowerCase(),
        image: (Array.isArray(item.images) && item.images[0]) || item.image || 'images/icon.svg'
      });
    });
  }

  const scored = pool.map(item => {
    let score = 0;
    if (currentCat && item.category === currentCat) score += 10;
    else if (currentCat && (item.category.includes(currentCat) || currentCat.includes(item.category))) score += 5;
    if (currentClass && item.name.toLowerCase().includes(currentClass)) score += 6;
    if (item.price > 0) score += 1;
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const picks = scored.slice(0, 4).map(s => s.item);

  if (!picks.length) {
    section.style.display = 'none';
    return;
  }

  grid.replaceChildren();
  picks.forEach(item => {
    const card = document.createElement('div');
    card.className = 'jk-related-card';
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.onclick = () => openBookDetailsModal(item.name);
    card.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openBookDetailsModal(item.name);
      }
    };

    const img = document.createElement('img');
    img.className = 'jk-related-img';
    img.src = item.image;
    img.alt = item.name;
    img.loading = 'lazy';

    const title = document.createElement('div');
    title.className = 'jk-related-name';
    title.textContent = item.name;

    const priceRow = document.createElement('div');
    priceRow.className = 'jk-related-price-row';
    const priceEl = document.createElement('span');
    priceEl.className = 'jk-related-price';
    priceEl.textContent = `₹${item.price}`;
    priceRow.appendChild(priceEl);
    if (item.mrp > item.price) {
      const mrpEl = document.createElement('span');
      mrpEl.className = 'jk-related-mrp';
      mrpEl.textContent = `₹${item.mrp}`;
      priceRow.appendChild(mrpEl);
    }

    card.append(img, title, priceRow);
    grid.appendChild(card);
  });

  section.style.display = 'block';
}

// Delegated click handler: clicking any grid product card opens its product detail view
document.addEventListener('click', (e) => {
  const card = e.target && e.target.closest ? e.target.closest('.hub-store-catalog-main .product-card, .hub-store-catalog-main .book-product-card') : null;
  if (!card) return;
  if (e.target.closest('button, a, input, select, .wishlist-icon, .carousel-arrow')) return;
  const titleEl = card.querySelector('.product-title');
  if (titleEl && typeof openBookDetailsModal === 'function') {
    openBookDetailsModal(titleEl.textContent.trim());
  }
});

function updateModalDeliveryEstimate(district) {
  const textEl = document.getElementById('modalDeliveryEstimateText');
  const countEl = document.getElementById('modalDeliveryCountdown');
  if (textEl) {
    textEl.innerHTML = `<i class="fa-solid fa-truck-fast"></i> Delivery options for <strong>${safeEscape(district)}</strong>; confirm availability and charges at checkout.`;
  }
  if (countEl) {
    countEl.textContent = 'Delivery timing is confirmed after PIN verification and order review.';
  }
}

function setModalPhoto(idx) {
  if (!currentModalImages || currentModalImages.length === 0) return;
  currentModalIndex = (idx + currentModalImages.length) % currentModalImages.length;
  
  const mainImg = document.getElementById('modalMainImg');
  if (mainImg) mainImg.src = currentModalImages[currentModalIndex];
  
  const countEl = document.getElementById('modalImgCounter');
  if (countEl) countEl.innerText = (currentModalIndex + 1) + ' / ' + currentModalImages.length;
  
  document.querySelectorAll('.modal-thumb').forEach((t, i) => {
    if (i === currentModalIndex) t.classList.add('active');
    else t.classList.remove('active');
  });
}

function cycleModalPhoto(delta) {
  setModalPhoto(currentModalIndex + delta);
}


// ==========================================
// DEDICATED STORE SEARCH & CATEGORY ENGINE
// ==========================================

let currentStoreCategory = 'all';
let currentStoreCatalogSort = 'featured';
const STORE_STUDY_PROFILE_KEY = 'jk_student_browse_profile';

function getStoreStudyProfile() {
  try {
    const profile = JSON.parse(localStorage.getItem(STORE_STUDY_PROFILE_KEY) || 'null');
    if (!profile || !/^(?:[1-9]|1[0-2])$/.test(String(profile.classLevel || ''))) return null;
    const board = ['all', 'jkbose', 'ncert'].includes(profile.board) ? profile.board : 'all';
    return { classLevel: String(profile.classLevel), board };
  } catch (error) {
    console.warn('Could not read the saved study profile:', error);
    return null;
  }
}

function updateStoreStudyProfileStatus(message) {
  const status = document.getElementById('storeStudyProfileStatus');
  if (status) status.textContent = message;
}

function saveStoreStudyProfile() {
  const classLevel = document.getElementById('storeStudyProfileClass')?.value || '';
  const board = document.getElementById('storeStudyProfileBoard')?.value || 'all';
  if (!/^(?:[1-9]|1[0-2])$/.test(classLevel)) {
    updateStoreStudyProfileStatus('Choose your class to see matching catalog listings.');
    return;
  }

  const profile = {
    classLevel,
    board: ['all', 'jkbose', 'ncert'].includes(board) ? board : 'all'
  };
  const classFilter = document.getElementById('storeClassFilter');
  const boardFilter = document.getElementById('storeBoardFilter');
  if (classFilter) classFilter.value = profile.classLevel;
  if (boardFilter) boardFilter.value = profile.board;

  let saved = true;
  try {
    localStorage.setItem(STORE_STUDY_PROFILE_KEY, JSON.stringify(profile));
  } catch (error) {
    saved = false;
    console.warn('Could not save the study profile on this device:', error);
  }

  applyStoreAdvancedFilters();
  const boardLabel = profile.board === 'jkbose' ? ' · JKBOSE' : profile.board === 'ncert' ? ' · NCERT / CBSE' : '';
  updateStoreStudyProfileStatus(
    `${saved ? 'Profile saved on this device.' : 'Could not save the profile on this device; filters are applied for now.'} Showing listings tagged for Class ${profile.classLevel}${boardLabel}.`
  );
}

function restoreStoreStudyProfile() {
  const profile = getStoreStudyProfile();
  if (!profile) return;

  const profileClass = document.getElementById('storeStudyProfileClass');
  const profileBoard = document.getElementById('storeStudyProfileBoard');
  const classFilter = document.getElementById('storeClassFilter');
  const boardFilter = document.getElementById('storeBoardFilter');
  if (profileClass) profileClass.value = profile.classLevel;
  if (profileBoard) profileBoard.value = profile.board;
  if (classFilter) classFilter.value = profile.classLevel;
  if (boardFilter) boardFilter.value = profile.board;

  const boardLabel = profile.board === 'jkbose' ? ' · JKBOSE' : profile.board === 'ncert' ? ' · NCERT / CBSE' : '';
  updateStoreStudyProfileStatus(`Showing listings tagged for Class ${profile.classLevel}${boardLabel}. Update or clear your profile any time.`);
}

function clearStoreStudyProfile() {
  try {
    localStorage.removeItem(STORE_STUDY_PROFILE_KEY);
  } catch (error) {
    console.warn('Could not clear the saved study profile:', error);
    updateStoreStudyProfileStatus('Could not clear the saved profile from this device.');
    return;
  }

  const profileClass = document.getElementById('storeStudyProfileClass');
  const profileBoard = document.getElementById('storeStudyProfileBoard');
  const classFilter = document.getElementById('storeClassFilter');
  const boardFilter = document.getElementById('storeBoardFilter');
  if (profileClass) profileClass.value = '';
  if (profileBoard) profileBoard.value = 'all';
  if (classFilter) classFilter.value = 'all';
  if (boardFilter) boardFilter.value = 'all';
  applyStoreAdvancedFilters();
  updateStoreStudyProfileStatus('Study profile cleared. You can still filter the catalog manually.');
}

function setStoreCatalogSort(sortOrder) {
  currentStoreCatalogSort = ['price-low', 'price-high'].includes(sortOrder) ? sortOrder : 'featured';
  const catalog = document.getElementById('hubStoreCatalog');
  if (!catalog) return;

  catalog.querySelectorAll('.product-grid').forEach(grid => {
    const cards = Array.from(grid.children).filter(card => card.matches('.book-product-card, .product-card'));
    if (cards.length < 2) return;

    cards.forEach((card, index) => {
      if (!Number.isFinite(Number(card.dataset.catalogFeaturedOrder))) {
        card.dataset.catalogFeaturedOrder = String(index);
      }
    });

    const sortedCards = cards.slice().sort((a, b) => {
      if (currentStoreCatalogSort === 'featured') {
        return Number(a.dataset.catalogFeaturedOrder) - Number(b.dataset.catalogFeaturedOrder);
      }

      const readPrice = card => {
        const priceText = card.querySelector('.product-price')?.textContent || '';
        const price = Number(priceText.replace(/[^\d.]/g, ''));
        return Number.isFinite(price) ? price : null;
      };
      const priceA = readPrice(a);
      const priceB = readPrice(b);
      if (priceA === null || priceB === null) {
        if (priceA === priceB) return Number(a.dataset.catalogFeaturedOrder) - Number(b.dataset.catalogFeaturedOrder);
        return priceA === null ? 1 : -1;
      }
      const direction = currentStoreCatalogSort === 'price-low' ? 1 : -1;
      return direction * (priceA - priceB)
        || Number(a.dataset.catalogFeaturedOrder) - Number(b.dataset.catalogFeaturedOrder);
    });

    const cardSet = new Set(cards);
    let sortedIndex = 0;
    const reorderedNodes = Array.from(grid.childNodes).map(node => {
      if (!cardSet.has(node)) return node;
      return sortedCards[sortedIndex++];
    });
    grid.replaceChildren(...reorderedNodes);
  });
}

function getStoreAdvancedFilterValues() {
  return {
    classLevel: document.getElementById('storeClassFilter')?.value || 'all',
    subject: (document.getElementById('storeSubjectFilter')?.value || '').trim().toLowerCase(),
    board: document.getElementById('storeBoardFilter')?.value || 'all',
    minPrice: Number(document.getElementById('storeMinPrice')?.value) || 0,
    maxPrice: Number(document.getElementById('storeMaxPrice')?.value) || 0,
    availability: document.getElementById('storeAvailabilityFilter')?.value || 'all'
  };
}

function hasActiveStoreAdvancedFilters(filters = getStoreAdvancedFilterValues()) {
  return filters.classLevel !== 'all' || !!filters.subject || filters.board !== 'all' ||
    filters.minPrice > 0 || filters.maxPrice > 0 || filters.availability !== 'all';
}

function matchesStoreAdvancedFilters(card, filters = getStoreAdvancedFilterValues()) {
  const title = card.querySelector('.product-title, .book-title, h3, h4')?.textContent.trim() || '';
  const description = card.querySelector('.product-desc, .book-author, p')?.textContent.trim() || '';
  const content = `${title} ${description} ${card.textContent} ${card.dataset.subject || ''} ${card.dataset.board || ''}`.toLowerCase();
  const priceText = card.querySelector('.product-price, .book-price')?.textContent || '';
  const price = Number(priceText.replace(/[^\d.]/g, '')) || 0;

  if (filters.classLevel !== 'all') {
    const level = filters.classLevel;
    const classPattern = new RegExp(`\\bclass\\s*${level}\\b|\\b${level}(?:st|nd|rd|th)\\b`, 'i');
    if (card.dataset.classLevel !== level && !classPattern.test(content)) return false;
  }

  if (filters.subject && !content.includes(filters.subject)) return false;

  if (filters.board === 'jkbose' && card.dataset.board !== 'JKBOSE' && !/\b(jk\s*bose|jkbose|jk board|jammu and kashmir board)\b/i.test(content)) return false;
  if (filters.board === 'ncert' && card.dataset.board !== 'NCERT / CBSE' && !/\b(ncert|cbse)\b/i.test(content)) return false;

  if (filters.minPrice && price < filters.minPrice) return false;
  if (filters.maxPrice && price > filters.maxPrice) return false;

  if (filters.availability !== 'all') {
    const outOfStock = card.dataset.stockStatus
      ? card.dataset.stockStatus === 'out_of_stock'
      : isProductOutOfStock(title);
    if (filters.availability === 'in_stock' && outOfStock) return false;
    if (filters.availability === 'out_of_stock' && !outOfStock) return false;
  }
  return true;
}

function applyStoreAdvancedFilters() {
  handleStoreLiveSearch(document.getElementById('storeSearchInput')?.value || '');
}

function updateStoreCatalogCount(count) {
  const countEl = document.getElementById('storeCatalogCount');
  if (!countEl) return;
  countEl.textContent = `${count} product${count === 1 ? '' : 's'}`;
}

function clearStoreAdvancedFilters() {
  ['storeClassFilter', 'storeBoardFilter', 'storeAvailabilityFilter'].forEach(id => {
    const select = document.getElementById(id);
    if (select) select.value = 'all';
  });
  ['storeSubjectFilter', 'storeMinPrice', 'storeMaxPrice'].forEach(id => {
    const input = document.getElementById(id);
    if (input) input.value = '';
  });
  applyStoreAdvancedFilters();
}

function getCardCategoryType(card) {
  if (!card) return 'all';
  const explicitCat = (card.getAttribute('data-category') || '').trim().toLowerCase();
  if (explicitCat) {
    if (explicitCat === 'books' || explicitCat === 'book' || explicitCat === 'novels' || explicitCat === 'novel') return 'novels';
    if (explicitCat === 'school-books' || explicitCat === 'school' || explicitCat === 'textbooks') return 'school-books';
    if (explicitCat === 'school-copies' || explicitCat === 'copies' || explicitCat === 'copy' || explicitCat === 'registers') return 'copies';
    if (explicitCat === 'stationery' || explicitCat === 'stationary') return 'stationery';
    if (explicitCat === 'academic' || explicitCat === 'pyq' || explicitCat === 'notes') return 'academic';
    if (explicitCat === 'digital' || explicitCat === 'forms') return 'digital';
    if (explicitCat === 'coming-soon') return 'coming-soon';
    if (explicitCat === 'resin' || explicitCat === 'art') return 'resin';
    return explicitCat;
  }
  if (card.closest('#copiesGrid')) return 'copies';
  if (card.closest('#schoolBooksGrid')) return 'school-books';
  if (card.closest('#comingSoonGrid')) return 'coming-soon';
  if (card.classList.contains('book-product-card')) return 'novels';
  const text = (card.textContent || '').toLowerCase();
  if (text.includes('coming soon') || text.includes('launching soon') || text.includes('pre-book')) return 'coming-soon';
  if (text.includes('resin') || text.includes('rehal') || text.includes('quran stand') || text.includes('geode') || text.includes('ayat-ul-kursi') || text.includes('bookmark') || text.includes('keychain')) return 'resin';
  if (text.includes('copies (pack') || text.includes('exercise copies') || text.includes('college register') || text.includes('practical lab copy') || text.includes('hardcover register') || text.includes('four-line english') || text.includes('two-line urdu') || text.includes('math square grid')) return 'copies';
  if (text.includes('complete book set') || text.includes('textbooks set') || text.includes('medical set') || text.includes('non-med set') || text.includes('commerce set') || text.includes('arts set') || text.includes('school book')) return 'school-books';
  if (text.includes('pyqs') || text.includes('instant notes') || text.includes('survival kit') || text.includes('solved papers')) return 'academic';
  if (text.includes('table') || text.includes('diary') || text.includes('pen') || text.includes('geometry') || text.includes('quran') || text.includes('lamp') || text.includes('paper') || text.includes('spectra')) return 'stationery';
  if (text.includes('form filling') || text.includes('digital') || text.includes('scholarship')) return 'digital';
  return 'stationery';
}

const SEARCH_SYNONYMS = {
  'resin': ['resin', 'epoxy', 'quran stand', 'rehal', 'bookmark', 'keychain', 'clock', 'pen stand', 'ayat-ul-kursi', 'geode'],
  'art': ['resin', 'quran stand', 'rehal', 'bookmark', 'keychain', 'clock', 'pen stand', 'ayat-ul-kursi'],
  'quran': ['quran stand', 'rehal', 'ayat-ul-kursi', 'islamic', 'bismillah'],
  'rehal': ['quran stand', 'rehal', 'folding quran stand'],
  'bookmark': ['resin bookmark', 'bismillah calligraphy & 24k gold leaf resin bookmark', 'bookmark'],
  'keychain': ['keychain', 'resin keychain', 'black & gold luxe word / initial resin keychain'],
  'clock': ['wall clock', 'geode clock', 'dal lake ocean wave 3d geode wall clock'],
  'stand': ['desk pen stand', 'folding study table', 'holder', 'pen stand', 'botanical crystal resin pen stand'],
  'penstand': ['desk pen stand'],
  'pen stand': ['desk pen stand'],
  'pen': ['desk pen stand', 'gel pen', 'ball pen', 'pen set', 'stationery', 'highlighter'],
  'holder': ['desk pen stand'],
  'desk': ['desk pen stand', 'folding study table'],
  'table': ['folding study table', 'study desk'],
  'paper': ['spectra paper a4', 'a4 sheet paper', 'copier paper', 'jk copier', 'paper rim', 'solved papers', 'pyq'],
  'papers': ['spectra paper a4', 'a4 sheet paper', 'copier paper', 'jk copier', 'paper rim', 'solved papers', 'pyq'],
  'a4': ['spectra paper a4', 'a4 sheet paper', 'copier paper', 'jk copier'],
  'rim': ['a4 sheet paper', 'copier paper'],
  'sheet': ['spectra paper a4', 'a4 sheet paper'],
  'sheets': ['spectra paper a4', 'a4 sheet paper'],
  'spectra': ['spectra paper a4', 'a4 sheet paper', 'copier paper'],
  'copy': ['copies', 'register', 'registers', 'spiral copies', 'spiral bundle', 'spiral', 'exercise copy', 'notebook'],
  'copies': ['copies', 'register', 'registers', 'spiral copies', 'spiral bundle', 'spiral', 'exercise copies', 'college register', 'practical lab copy'],
  'notebook': ['exercise copies', 'college register', 'practical lab copy', 'diary', 'spiral copies', 'registers'],
  'register': ['register', 'registers', 'spiral copies', 'spiral bundle', 'spiral copies set of 6', 'college register', 'hardcover register', 'copies'],
  'registers': ['register', 'registers', 'spiral copies', 'spiral bundle', 'spiral copies set of 6', 'college register', 'hardcover register', 'copies'],
  'spiral': ['spiral copies', 'spiral bundle', 'spiral copies set of 6', 'spiral', 'copies', 'register', 'registers'],
  'pyq': ['pyqs', 'previous year question papers', 'solved papers', 'printed pyqs & syllabus', 'jkbose board solved papers & guide'],
  'pyqs': ['pyqs', 'previous year question papers', 'solved papers', 'printed pyqs & syllabus', 'jkbose board solved papers & guide'],
  'solved': ['jkbose board solved papers & guide', 'pyqs', 'solved papers'],
  'jkbose': ['jkbose board solved papers & guide', 'printed pyqs & syllabus', '10th', '11th', '12th'],
  'notes': ['instant notes', 'handwritten notes', 'quick revision', 'survival kit'],
  'novel': ['atomic habits', 'psychology of money', 'ikigai', 'rich dad poor dad', 'alchemist'],
  'novels': ['atomic habits', 'psychology of money', 'ikigai', 'rich dad poor dad', 'alchemist'],
  'book': ['books', 'ncert', 'novel', 'guide', 'textbook'],
  'books': ['books', 'ncert', 'novel', 'guide', 'textbook'],
  'atomic': ['atomic habits'],
  'habits': ['atomic habits'],
  'money': ['psychology of money'],
  'ikigai': ['ikigai'],
  'alchemist': ['the alchemist'],
  'lamp': ['rechargeable study lamp', 'led lamp', 'study lamp'],
  'light': ['rechargeable study lamp'],
  'diary': ['executive student diary & planner', 'diary'],
  'planner': ['executive student diary & planner'],
  'geometry': ['mathematical drawing geometry box', 'geometry box'],
  'scale': ['mathematical drawing geometry box'],
  'compass': ['mathematical drawing geometry box'],
  'calculator': ['fx-991ex scientific calculator', 'scientific calculator'],
  'bottle': ['smart temperature led water bottle (custom laser engraved)', 'water bottle', 'bottle'],
  'water bottle': ['smart temperature led water bottle (custom laser engraved)', 'water bottle'],
  'backpack': ['ergonomic student backpack (school & college)', 'backpack', 'bag'],
  'bag': ['ergonomic student backpack (school & college)', 'backpack', 'bag'],
  'pack': ['ergonomic student backpack (school & college)'],
  'frame': ['customized acrylic / wooden memory photo frame', 'frame'],
  'photo frame': ['customized acrylic / wooden memory photo frame'],
  'custom': ['customized acrylic / wooden memory photo frame', 'smart temperature led water bottle (custom laser engraved)'],
  'customise': ['customized acrylic / wooden memory photo frame', 'smart temperature led water bottle (custom laser engraved)'],
  'customisation': ['customized acrylic / wooden memory photo frame', 'smart temperature led water bottle (custom laser engraved)'],
  'highlighter': ['pastel highlighter set (6 shades)'],
  'highlighters': ['pastel highlighter set (6 shades)'],
  'quran': ['the holy quran', 'quran pak with urdu translation']
};

function selectSearchSuggestion(productName) {
  const input = document.getElementById('storeSearchInput');
  const suggestionsBox = document.getElementById('storeSearchSuggestions');
  if (input) input.value = productName;
  if (suggestionsBox) suggestionsBox.style.display = 'none';
  handleStoreLiveSearch(productName);
  const sec = document.getElementById('topSearchResultsSection');
  if (sec) {
    sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
window.selectSearchSuggestion = selectSearchSuggestion;

document.addEventListener('click', function(e) {
  const container = document.getElementById('storeSearchContainer');
  const suggestionsBox = document.getElementById('storeSearchSuggestions');
  if (suggestionsBox && container && !container.contains(e.target)) {
    suggestionsBox.style.display = 'none';
  }
});

function handleStoreLiveSearch(query) {
  const q = String(query || '').trim().toLowerCase();
  const clearBtn = document.getElementById('storeSearchClear');
  const feedback = document.getElementById('storeSearchFeedback');
  const countText = document.getElementById('searchResultCountText');
  const emptyState = document.getElementById('noStoreResults');
  const topResultsSec = document.getElementById('topSearchResultsSection');
  const topResultsGrid = document.getElementById('topSearchResultsGrid');
  const topResultsHeading = document.getElementById('topSearchResultsHeading');
  const topResultsSubtitle = document.getElementById('topSearchResultsSubtitle');
  const suggestionsBox = document.getElementById('storeSearchSuggestions');

  if (clearBtn) clearBtn.style.display = q ? 'flex' : 'none';

  // Base cards in store (exclude any search clones in top results section)
  const allCards = Array.from(document.querySelectorAll('.book-product-card, .product-card')).filter(c => !c.closest('#topSearchResultsSection'));

  // Section titles
  const secNovels = document.getElementById('section-novels');
  const secCopies = document.getElementById('section-copies');
  const secSchoolBooks = document.getElementById('section-school-books');
  const secAcademic = document.getElementById('section-academic');
  const secComingSoon = document.getElementById('section-coming-soon');
  const secDigital = document.getElementById('section-digital');

  if (!q) {
    // Search is inactive: restore standard category view
    if (topResultsSec) topResultsSec.style.display = 'none';
    if (topResultsGrid) topResultsGrid.innerHTML = '';
    if (suggestionsBox) {
      suggestionsBox.style.display = 'none';
      suggestionsBox.innerHTML = '';
    }
    if (emptyState) emptyState.style.display = 'none';

    let matchCount = 0;
    allCards.forEach(card => {
      const cardCat = getCardCategoryType(card);
      const catMatch = (currentStoreCategory === 'all' || currentStoreCategory === cardCat);
      if (catMatch && matchesStoreAdvancedFilters(card) && matchesSchoolBooksClass(card)) {
        card.style.display = 'flex';
        matchCount++;
      } else {
        card.style.display = 'none';
      }
    });
    const hasAdvancedFilters = hasActiveStoreAdvancedFilters();
    if (emptyState) emptyState.style.display = hasAdvancedFilters && matchCount === 0 ? 'block' : 'none';

    if (secComingSoon) {
      const parentHeading = secComingSoon.closest('div');
      const hasVisibleComingSoon = Array.from(document.querySelectorAll('#comingSoonGrid .product-card')).some(c => c.style.display !== 'none');
      if (parentHeading) parentHeading.style.display = hasVisibleComingSoon ? 'flex' : 'none';
    }
    if (secCopies) {
      const parentHeading = document.getElementById('school-copies-header');
      const hasVisibleCopies = Array.from(document.querySelectorAll('#copiesGrid .product-card')).some(c => c.style.display !== 'none');
      if (parentHeading) parentHeading.style.display = hasVisibleCopies ? 'flex' : 'none';
    }
    if (secSchoolBooks) {
      const parentHeading = document.getElementById('school-books-header');
      const hasVisibleSchoolBooks = Array.from(document.querySelectorAll('#schoolBooksGrid .product-card')).some(c => c.style.display !== 'none');
      if (parentHeading) parentHeading.style.display = hasVisibleSchoolBooks ? 'flex' : 'none';
    }
    if (secNovels) {
      const hasVisibleNovels = Array.from(document.querySelectorAll('.book-product-card')).some(c => c.style.display !== 'none');
      secNovels.style.display = hasVisibleNovels ? 'flex' : 'none';
    }
    const novelsCard = document.querySelector('.novels-showcase-card');
    if (novelsCard) novelsCard.style.display = 'flex';
    if (secAcademic) {
      const hasVisibleAcademic = Array.from(document.querySelectorAll('.product-card')).some(c => {
        const cat = getCardCategoryType(c);
        return (cat === 'academic' || cat === 'stationery') && c.style.display !== 'none';
      });
      secAcademic.style.display = hasVisibleAcademic ? 'block' : 'none';
    }
    if (secDigital) {
      const hasVisibleDigital = Array.from(document.querySelectorAll('.product-card')).some(c => {
        const cat = getCardCategoryType(c);
        return (cat === 'digital') && c.style.display !== 'none';
      });
      secDigital.style.display = hasVisibleDigital ? 'block' : 'none';
    }

    if (feedback && countText) {
      if (currentStoreCategory !== 'all' || hasAdvancedFilters) {
        feedback.style.display = 'flex';
        countText.innerText = `Showing ${matchCount} matching item${matchCount === 1 ? '' : 's'}`;
      } else {
        feedback.style.display = 'none';
      }
    }
    updateStoreCatalogCount(matchCount);
    return;
  }

  // Active query: Tokenize and score cards
  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
  const scoredMatches = [];

  allCards.forEach(card => {
    const titleEl = card.querySelector('.product-title, .book-title, h3, h4');
    const title = titleEl ? titleEl.textContent.trim() : '';
    const descEl = card.querySelector('.product-desc, .book-author, p');
    const desc = descEl ? descEl.textContent.trim() : '';
    const priceEl = card.querySelector('.product-price, .book-price');
    const price = priceEl ? priceEl.textContent.trim() : '';
    const imgEl = card.querySelector('img');
    const img = imgEl ? (imgEl.getAttribute('src') || '') : '';
    const cardCat = getCardCategoryType(card);
    if (!matchesStoreAdvancedFilters(card) || !matchesSchoolBooksClass(card)) return;

    const titleLower = title.toLowerCase();
    const descLower = desc.toLowerCase();
    const fullText = (titleLower + ' ' + descLower + ' ' + cardCat + ' ' + (card.dataset.category || '') + ' ' + (card.textContent || '').toLowerCase());

    let score = 0;

    // Direct title phrase matches
    if (titleLower === q) {
      score += 350;
    } else if (titleLower.startsWith(q)) {
      score += 220;
    } else if (titleLower.includes(q)) {
      score += 160;
    }

    // Token analysis
    let matchedTitleTokens = 0;
    let matchedAnyTokens = 0;
    tokens.forEach(tok => {
      if (titleLower.includes(tok)) {
        matchedTitleTokens++;
        matchedAnyTokens++;
        score += 45;
      } else if (descLower.includes(tok)) {
        matchedAnyTokens++;
        score += 20;
      } else if (fullText.includes(tok)) {
        matchedAnyTokens++;
        score += 10;
      }
    });

    if (tokens.length > 1 && matchedTitleTokens === tokens.length) {
      score += 140; // All tokens in title (e.g., "pen stand" in "Desk Pen Stand")
    }

    // Synonym expansion
    for (const [synKey, targetList] of Object.entries(SEARCH_SYNONYMS)) {
      const isSynActive = (q === synKey || q.includes(synKey) || tokens.includes(synKey));
      if (isSynActive) {
        for (const target of targetList) {
          if (titleLower.includes(target)) {
            score += 90;
            break;
          }
        }
      }
    }

    // Category affinity bonus if user was viewing that category
    if (currentStoreCategory !== 'all' && cardCat === currentStoreCategory) {
      score += 15;
    }

    if (score > 0 && matchedAnyTokens > 0) {
      scoredMatches.push({
        card,
        title,
        desc,
        price,
        img,
        cardCat,
        score
      });
    }
  });

  // Sort descending by highest score
  scoredMatches.sort((a, b) => b.score - a.score);

  // Hide all original cards and standard section headings during search to avoid duplication and clutter
  allCards.forEach(c => c.style.display = 'none');
  if (secNovels) secNovels.style.display = 'none';
  const novelsCard = document.querySelector('.novels-showcase-card');
  if (novelsCard) novelsCard.style.display = 'none';
  const copiesHeader = document.getElementById('school-copies-header');
  if (copiesHeader) copiesHeader.style.display = 'none';
  const schoolBooksHeader = document.getElementById('school-books-header');
  if (schoolBooksHeader) schoolBooksHeader.style.display = 'none';
  if (secAcademic) secAcademic.style.display = 'none';
  if (secComingSoon) { const p = secComingSoon.closest('div'); if (p) p.style.display = 'none'; }
  if (secDigital) secDigital.style.display = 'none';

  if (scoredMatches.length > 0) {
    if (topResultsSec && topResultsGrid) {
      topResultsSec.style.display = 'block';
      if (topResultsHeading) {
        topResultsHeading.textContent = `Matching Products for "${query}" (${scoredMatches.length})`;
      }
      if (topResultsSubtitle) {
        topResultsSubtitle.innerText = `Top-ranked items surfaced first. Tap Buy Now or Add to Cart to order.`;
      }

      topResultsGrid.innerHTML = '';
      scoredMatches.forEach(item => {
        const clone = item.card.cloneNode(true);
        clone.style.display = 'flex';
        topResultsGrid.appendChild(clone);
      });
    }

    // Populate auto-suggestions dropdown (top 5)
    if (suggestionsBox) {
      const topSuggestions = scoredMatches.slice(0, 5);
      suggestionsBox.innerHTML = topSuggestions.map(item => {
        const safeTitle = item.title.replace(/'/g, "\\'").replace(/"/g, '&quot;');
        return `
          <div class="search-sugg-item" onclick="selectSearchSuggestion('${safeTitle}')">
            <img src="${item.img || 'images/favicon.png'}" class="search-sugg-thumb" alt="${safeTitle}" onerror="this.src='images/favicon.png'">
            <div style="flex: 1; min-width: 0;">
              <div class="sugg-title" style="font-weight: 700; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${item.title}</div>
              <div style="font-size: 12px; color: #64748b; display: flex; align-items: center; gap: 8px; margin-top: 2px;">
                <span style="font-weight: 800; color: #16a34a;">${item.price}</span>
                <span class="sugg-cat" style="background: #eff6ff; color: #2563eb; padding: 1px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; text-transform: capitalize;">${item.cardCat}</span>
              </div>
            </div>
            <i class="fa-solid fa-arrow-right" style="color: #94a3b8; font-size: 12px;"></i>
          </div>
        `;
      }).join('');
      suggestionsBox.style.display = 'block';
    }

    if (emptyState) emptyState.style.display = 'none';

    if (feedback && countText) {
      feedback.style.display = 'flex';
      countText.innerText = `Found ${scoredMatches.length} item${scoredMatches.length === 1 ? '' : 's'} matching "${query}"`;
    }
  } else {
    // No matches
    if (topResultsSec) topResultsSec.style.display = 'none';
    if (topResultsGrid) topResultsGrid.innerHTML = '';
    if (suggestionsBox) {
      suggestionsBox.style.display = 'none';
      suggestionsBox.innerHTML = '';
    }
    if (emptyState) emptyState.style.display = 'block';

    if (feedback && countText) {
      feedback.style.display = 'flex';
      countText.innerText = `0 items found for "${query}"`;
    }
  }

  updateStoreCatalogCount(scoredMatches.length);

  // Real Visitor Analytics: Track student search query & demand
  if (q && q.length >= 2) {
    if (window._storeSearchTimer) clearTimeout(window._storeSearchTimer);
    window._storeSearchTimer = setTimeout(() => {
      if (window.JKAnalytics) {
        JKAnalytics.trackSearch(query, scoredMatches.length);
      }
    }, 700);
  }
}

function setStoreCategoryFilter(cat, btnEl) {
  currentStoreCategory = cat;
  document.querySelectorAll('.store-filter-btn').forEach(btn => btn.classList.remove('active'));
  if (btnEl) {
    btnEl.classList.add('active');
  } else {
    const target = document.querySelector(`.store-filter-btn[data-category="${cat}"]`);
    if (target) target.classList.add('active');
  }

  const q = document.getElementById('storeSearchInput') ? document.getElementById('storeSearchInput').value : '';
  handleStoreLiveSearch(q);
}

function clearStoreSearch() {
  const input = document.getElementById('storeSearchInput');
  const clearBtn = document.getElementById('storeSearchClear');
  const topResultsSec = document.getElementById('topSearchResultsSection');
  const topResultsGrid = document.getElementById('topSearchResultsGrid');
  const suggestionsBox = document.getElementById('storeSearchSuggestions');
  const emptyState = document.getElementById('noStoreResults');
  const feedback = document.getElementById('storeSearchFeedback');

  if (input) input.value = '';
  if (clearBtn) clearBtn.style.display = 'none';
  if (suggestionsBox) {
    suggestionsBox.style.display = 'none';
    suggestionsBox.innerHTML = '';
  }
  if (topResultsSec) topResultsSec.style.display = 'none';
  if (topResultsGrid) topResultsGrid.innerHTML = '';
  if (emptyState) emptyState.style.display = 'none';
  if (feedback) feedback.style.display = 'none';

  setStoreCategoryFilter('all', document.querySelector('.store-filter-btn[data-category="all"]'));
}

function handleUrlCategoryHash() {
  const hash = window.location.hash.replace('#', '').toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const catParam = (params.get('category') || hash).toLowerCase();
  const queryParam = params.get('q') || '';

  if (catParam) {
    if (typeof openStoreCategorySection === 'function') {
      openStoreCategorySection(catParam, queryParam);
    } else {
      if (catParam === 'novels' || catParam === 'books') {
        setStoreCategoryFilter('novels');
      } else if (catParam === 'academic' || catParam === 'notes') {
        setStoreCategoryFilter('academic');
      } else if (catParam === 'stationery') {
        setStoreCategoryFilter('stationery');
      } else if (catParam === 'digital' || catParam === 'services') {
        setStoreCategoryFilter('digital');
      }
    }
  } else if (queryParam) {
    const searchInput = document.getElementById('storeSearchInput');
    if (searchInput) {
      searchInput.value = queryParam;
      handleStoreLiveSearch(queryParam);
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', handleUrlCategoryHash);
} else {
  handleUrlCategoryHash();
}
window.addEventListener('hashchange', handleUrlCategoryHash);

// =========================================================
// STORE OWNER PRODUCT CATALOG MANAGEMENT (4-PHOTO UPLOAD & SYNC)
// =========================================================

const DEFAULT_PUBLISHED_PRODUCTS = [
  {
    "id": "PRD-1792043438782",
    "name": "Spectra paper A4",
    "title": "Spectra paper A4",
    "category": "stationery",
    "price": 249,
    "mrp": 349,
    "badge": "✨ Fresh Stock",
    "desc": "Premium A4 sheets, best for printing notes and documents",
    "photos": [
      "images/products/spectra-paper-a4-1.jpg",
      "images/products/spectra-paper-a4-2.jpg"
    ],
    "image": "images/products/spectra-paper-a4-1.jpg"
  },
  {
    "id": "PRD-1792077265980",
    "name": "DOMS COLOUR PENCILS",
    "title": "DOMS COLOUR PENCILS",
    "category": "stationery",
    "price": 39,
    "mrp": 59,
    "badge": "🔥 Bestseller",
    "desc": "Doms colour pencils For Good drawing Unbreakable,premium, original.",
    "photos": [
      "images/products/doms-colour-pencils-1.jpg"
    ],
    "image": "images/products/doms-colour-pencils-1.jpg"
  },
  {
    "id": "PRD-1792077365690",
    "name": "DOMS SMALL COLOUR PENCILS",
    "title": "DOMS SMALL COLOUR PENCILS",
    "category": "stationery",
    "price": 26,
    "mrp": 39,
    "badge": "🔥 Bestseller",
    "desc": "DOMS highly demanded Small Pencil colours, Original high Quality Colour.",
    "photos": [
      "images/products/doms-small-colour-pencils-1.jpg"
    ],
    "image": "images/products/doms-small-colour-pencils-1.jpg"
  },
  {
    "id": "PRD-1792077436674",
    "name": "Classmate Geometry Box",
    "title": "Classmate Geometry Box",
    "category": "stationery",
    "price": 185,
    "mrp": 200,
    "badge": "✨ Featured",
    "desc": "CLASSMATE Geometry Box, Mathematical Tools scales And formula sheet in it.",
    "photos": [
      "images/products/classmate-geometry-box-1.jpg"
    ],
    "image": "images/products/classmate-geometry-box-1.jpg"
  },
  {
    "id": "PRD-1792077512334",
    "name": "WATER COLOURS DOMS",
    "title": "WATER COLOURS DOMS",
    "category": "stationery",
    "price": 59,
    "mrp": 70,
    "badge": "✨ Fresh Stock",
    "desc": "Water colours Doms, For water drawing painting and diagrams...",
    "photos": [
      "images/products/water-colours-doms-1.jpg"
    ],
    "image": "images/products/water-colours-doms-1.jpg"
  },
  {
    "id": "PRD-1792077609528",
    "name": "DOMS GLUE STICK 10 PCS",
    "title": "DOMS GLUE STICK 10 PCS",
    "category": "stationery",
    "price": 110,
    "mrp": 149,
    "badge": "🔥 Bestseller",
    "desc": "Newly launched,good quality Glue For sticking the notes diagrams and photographs",
    "photos": [
      "images/products/doms-glue-stick-10-pcs-1.jpg"
    ],
    "image": "images/products/doms-glue-stick-10-pcs-1.jpg"
  },
  {
    "id": "PRD-1792077729941",
    "name": "NIXON DOMS PEN BUNDLE",
    "title": "NIXON DOMS PEN BUNDLE",
    "category": "stationery",
    "price": 112,
    "mrp": 149,
    "badge": "✨ Fresh Stock",
    "desc": "SMOOTH INXON PENS Bundle JUST ARRIVED GOOD QUALITY NOTES WRITTING AND BEAT FOR BOARD EXAMS",
    "photos": [
      "images/products/nixon-doms-pen-bundle-1.jpg"
    ],
    "image": "images/products/nixon-doms-pen-bundle-1.jpg"
  },
  {
    "id": "PRD-1792077813239",
    "name": "PENCILS",
    "title": "PENCILS",
    "category": "stationery",
    "price": 79,
    "mrp": 99,
    "badge": "✨ Fresh Stock",
    "desc": "DOMS PENCILS PACK, Dark and neat handwriting pencils for students",
    "photos": [
      "images/products/pencils-1.jpg"
    ],
    "image": "images/products/pencils-1.jpg"
  },
  {
    "id": "PRD-1795461871490",
    "name": "Wesley Milestone Backpack (Grey & Black)",
    "title": "Wesley Milestone Backpack (Grey & Black)",
    "category": "stationery",
    "price": 899,
    "mrp": 1499,
    "badge": "✨ Fresh Stock",
    "desc": "PREMIUM BACKPACK FOR SCHOOL AND LAPTOP",
    "photos": [
      "images/products/wesley-milestone-backpack.jpg"
    ],
    "image": "images/products/wesley-milestone-backpack.jpg"
  },
  {
    "id": "PRD-1795462446020",
    "name": "Customisable Name LED Temperature Smart Water Bottle (500ml, Matte Black)",
    "title": "Customisable Name LED Temperature Smart Water Bottle (500ml, Matte Black)",
    "category": "stationery",
    "price": 379,
    "mrp": 599,
    "badge": "⚡ Fast Dispatch",
    "desc": "Customisable Name LED Temperature Display Insulated Water Bottle (500ml, Matte Black). Personalised with permanent laser engraving — ideal for students, office use, coaching, and gifting!",
    "photos": [
      "images/products/customisable-led-water-bottle.jpg"
    ],
    "image": "images/products/customisable-led-water-bottle.jpg"
  },
  {
    "id": "PRD-1795529389552",
    "name": "SPIRAL COPIES SET OF 6 (302-PAGES)",
    "title": "SPIRAL COPIES SET OF 6 (302-PAGES)",
    "category": "school-copies",
    "price": 929,
    "mrp": 990,
    "classLevel": "",
    "badge": "🔥 Bestseller",
    "desc": "SET OF 6 SPIRAL COPIES 300+ PAGES",
    "photos": [
      "images/products/spiral-copies-set-of-6.jpg"
    ],
    "image": "images/products/spiral-copies-set-of-6.jpg"
  },
  {
    "id": "PRD-1795444930762",
    "name": "CLASS 10TH BOOK SET",
    "title": "CLASS 10TH BOOK SET",
    "category": "school-books",
    "price": 1150,
    "mrp": 1999,
    "classLevel": "10",
    "badge": "🔥 Bestseller",
    "desc": "Complete JKBOSE Class 10th Textbook Set – 2027 Edition",
    "photos": [
      "images/products/class-10th-book-set.jpg"
    ],
    "image": "images/products/class-10th-book-set.jpg"
  },
  {
    "id": "PRD-1795446625545",
    "name": "CLASS 11TH-MED BOOK SET",
    "title": "CLASS 11TH-MED BOOK SET",
    "category": "school-books",
    "price": 750,
    "mrp": 1499,
    "classLevel": "11",
    "badge": "⚡ Fast Dispatch",
    "desc": "JKBOSE class 11th medical stream book set",
    "photos": [
      "images/products/class-11th-med-book-set.jpg"
    ],
    "image": "images/products/class-11th-med-book-set.jpg"
  },
  {
    "id": "PRD-1795447526751",
    "name": "CLASS 12TH-MED BOOK SET",
    "title": "CLASS 12TH-MED BOOK SET",
    "category": "school-books",
    "price": 750,
    "mrp": 1499,
    "classLevel": "12",
    "badge": "🔥 Bestseller",
    "desc": "JKBOSE class 12th medical stream book set",
    "photos": [
      "images/products/class-12th-med-book-set.jpg"
    ],
    "image": "images/products/class-12th-med-book-set.jpg"
  },
  {
    "id": "PRD-1795449320075",
    "name": "CLASS 11TH NON-MED BOOK SET",
    "title": "CLASS 11TH NON-MED BOOK SET",
    "category": "school-books",
    "price": 1000,
    "mrp": 1999,
    "classLevel": "11",
    "badge": "🔥 Bestseller",
    "desc": "JKBOSE CLASS 11th NON-MEDICAL BOOK SET",
    "photos": [
      "images/products/class-11th-non-med-book-set.jpg"
    ],
    "image": "images/products/class-11th-non-med-book-set.jpg"
  },
  {
    "id": "PRD-1795449535662",
    "name": "CLASS 12TH NON-MED BOOK SET",
    "title": "CLASS 12TH NON-MED BOOK SET",
    "category": "school-books",
    "price": 1000,
    "mrp": 1999,
    "classLevel": "12",
    "badge": "✨ Featured",
    "desc": "JKBOSE CLASS 12TH NON-MEDICAL BOOK SET",
    "photos": [
      "images/products/class-12th-non-med-book-set.jpg"
    ],
    "image": "images/products/class-12th-non-med-book-set.jpg"
  },
  {
    "id": "PRD-1795450473067",
    "name": "CLASS 9TH BOOK SET",
    "title": "CLASS 9TH BOOK SET",
    "category": "school-books",
    "price": 1019,
    "mrp": 1499,
    "classLevel": "9",
    "badge": "📚 Board Exam 2026",
    "desc": "JKBOSE CLASS 9TH COMPLETE BOOK SET 2027",
    "photos": [
      "images/products/class-9th-book-set.jpg"
    ],
    "image": "images/products/class-9th-book-set.jpg"
  },
  {
    "id": "PRD-1795450742606",
    "name": "CLASS 11TH-HUMANITIES BOOK SET",
    "title": "CLASS 11TH-HUMANITIES BOOK SET",
    "category": "school-books",
    "price": 1199,
    "mrp": 1999,
    "classLevel": "11",
    "badge": "✨ Featured",
    "desc": "JKBOSE CLASS 11TH HUMANITIES BOOK SET",
    "photos": [
      "images/products/class-11th-humanities-book-set.jpg"
    ],
    "image": "images/products/class-11th-humanities-book-set.jpg"
  },
  {
    "id": "PRD-1795450948664",
    "name": "CLASS 12TH-HUMANITIES BOOK SET",
    "title": "CLASS 12TH-HUMANITIES BOOK SET",
    "category": "school-books",
    "price": 1199,
    "mrp": 1999,
    "classLevel": "12",
    "badge": "🔥 Bestseller",
    "desc": "JKBOSE CLASS 12TH HUMANITIES STREAM COMPLETE BOOK SET",
    "photos": [
      "images/products/class-12th-humanities-book-set.jpg"
    ],
    "image": "images/products/class-12th-humanities-book-set.jpg"
  },
  {
    "id": "PRD-1795519089371",
    "name": "FOUNDATION COURSE CLASS 10TH",
    "title": "FOUNDATION COURSE CLASS 10TH",
    "category": "school-books",
    "price": 349,
    "mrp": 400,
    "classLevel": "10",
    "badge": "🔥 Bestseller",
    "desc": "FOUNDATION COURSE CLASS 10TH",
    "photos": [
      "images/products/foundation-course-physics-10th.jpg"
    ],
    "image": "images/products/foundation-course-physics-10th.jpg"
  },
  {
    "id": "PRD-1795519287298",
    "name": "CLASS 10TH-BIO FOUNDATION COURSE",
    "title": "CLASS 10TH-BIO FOUNDATION COURSE",
    "category": "school-books",
    "price": 499,
    "mrp": 600,
    "classLevel": "10",
    "badge": "🔥 Bestseller",
    "desc": "CLASS 1OTH-BIO FOUNDATION COURSE",
    "photos": [
      "images/products/foundation-course-bio-10th.jpg"
    ],
    "image": "images/products/foundation-course-bio-10th.jpg"
  },
  {
    "id": "PRD-1795519561610",
    "name": "CHEMISTRY MTG BOOK FOUNDATION COURSE",
    "title": "CHEMISTRY MTG BOOK FOUNDATION COURSE",
    "category": "school-books",
    "price": 499,
    "mrp": 550,
    "classLevel": "10",
    "badge": "🔥 Bestseller",
    "desc": "CHEMISTRY MTG BOOK FOUNDATION COURSE CLASS 10TH",
    "photos": [
      "images/products/foundation-course-chem-10th.jpg"
    ],
    "image": "images/products/foundation-course-chem-10th.jpg"
  },
  {
    "id": "PRD-1795543976195",
    "name": "MODERN-PERIODIC TABLE",
    "title": "MODERN-PERIODIC TABLE",
    "category": "stationery",
    "price": 19,
    "mrp": 19,
    "badge": "✨ Featured",
    "desc": "MODERN PERIODIC TABLE",
    "photos": [
      "images/products/modern-periodic-table.jpg"
    ],
    "image": "images/products/modern-periodic-table.jpg"
  },
  {
    "id": "PRD-1795545264747",
    "name": "BASIC CALCULATOR",
    "title": "BASIC CALCULATOR",
    "category": "stationery",
    "price": 80,
    "mrp": 129,
    "badge": "🔥 Bestseller",
    "desc": "CALCULATOR BASIC FOR STUDENTS",
    "photos": [
      "images/products/basic-calculator.jpg"
    ],
    "image": "images/products/basic-calculator.jpg"
  },
  {
    "id": "PRD-1795545713872",
    "name": "TRANSPARENT FILE (COVER SET OF 4 )",
    "title": "TRANSPARENT FILE (COVER SET OF 4 )",
    "category": "stationery",
    "price": 64,
    "mrp": 64,
    "badge": "⚡ Fast Dispatch",
    "desc": "SET OF 4 FILE-COVER",
    "photos": [
      "images/products/transparent-file-cover-4.jpg"
    ],
    "image": "images/products/transparent-file-cover-4.jpg"
  },
  {
    "id": "PRD-1795545966154",
    "name": "STICKY NOTES",
    "title": "STICKY NOTES",
    "category": "stationery",
    "price": 149,
    "mrp": 199,
    "badge": "🔥 Bestseller",
    "desc": "1 PACK OF FOUR COLOURED STICKY NOTES",
    "photos": [
      "images/products/sticky-notes-pack.jpg",
      "images/products/sticky-notes-pack-2.jpg"
    ],
    "image": "images/products/sticky-notes-pack.jpg"
  },
  {
    "id": "PRD-1795546693982",
    "name": "GLUE GUN",
    "title": "GLUE GUN",
    "category": "stationery",
    "price": 249,
    "mrp": 349,
    "badge": "✨ Fresh Stock",
    "desc": "Get quick, reliable bonding for all your DIY crafts, school projects, and everyday household repairs with this compact 20W Hot Melt Glue Gun.",
    "photos": [
      "images/products/glue-gun-20w.jpg",
      "images/products/glue-gun-20w-2.jpg"
    ],
    "image": "images/products/glue-gun-20w.jpg"
  },
  {
    "id": "PRD-1795549591672",
    "name": "EXAM CLIPBOARD (TRANSPARENT)",
    "title": "EXAM CLIPBOARD (TRANSPARENT)",
    "category": "stationery",
    "price": 139,
    "mrp": 199,
    "badge": "🔥 Bestseller",
    "desc": "CRYSTAL CLEAR EXAM CLIPBOARD",
    "photos": [
      "images/products/exam-clipboard-transparent.jpg",
      "images/products/exam-clipboard-transparent-2.jpg"
    ],
    "image": "images/products/exam-clipboard-transparent.jpg"
  },
  {
    "id": "PRD-1795556057443",
    "name": "ERASERS (DUST FREE)",
    "title": "ERASERS (DUST FREE)",
    "category": "stationery",
    "price": 50,
    "mrp": 60,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "PACK OF DUST FREE ERASERS",
    "photos": [
      "images/products/erasers-dust-free-7443-1.webp",
      "images/products/erasers-dust-free-7443-2.webp",
      "images/products/erasers-dust-free-7443-3.webp"
    ],
    "image": "images/products/erasers-dust-free-7443-1.webp"
  },
  {
    "id": "PRD-1795558780311",
    "name": "TRANSPARENT BOOK COVER ROLL SET OF (4)",
    "title": "TRANSPARENT BOOK COVER ROLL SET OF (4)",
    "category": "stationery",
    "price": 249,
    "mrp": 329,
    "paymentMode": "both",
    "badge": "🔥 Bestseller",
    "stock": 20,
    "desc": "CRYSTAL CLEAR TRANSPARENT BOOK COVER",
    "photos": [
      "images/products/transparent-book-cover-roll-set-of-4-0311-1.webp",
      "images/products/transparent-book-cover-roll-set-of-4-0311-2.webp"
    ],
    "image": "images/products/transparent-book-cover-roll-set-of-4-0311-1.webp",
    "contents": "4 ROLLS OF TRANSPARENT BOOK COVER"
  },
  {
    "id": "PRD-1795581538573",
    "name": "FLAIR Writometer 0.6mm Ball Pen Box Pack (5)",
    "title": "FLAIR Writometer 0.6mm Ball Pen Box Pack (5)",
    "category": "stationery",
    "price": 125,
    "mrp": 149,
    "paymentMode": "both",
    "badge": "🔥 Bestseller",
    "stock": 20,
    "desc": "PACK OF 5 SMOOTH WRITOMETER BALL PENS",
    "photos": [
      "images/products/flair-writometer-0-6mm-ball-pen-box-pack-5-8573-1.webp",
      "images/products/flair-writometer-0-6mm-ball-pen-box-pack-5-8573-2.webp",
      "images/products/flair-writometer-0-6mm-ball-pen-box-pack-5-8573-3.webp"
    ],
    "image": "images/products/flair-writometer-0-6mm-ball-pen-box-pack-5-8573-1.webp",
    "contents": "5 SMOOTH WRITO METRE"
  },
  {
    "id": "PRD-1795581697403",
    "name": "PHOTO ALBUM (50) PHOTOGRAPHS",
    "title": "PHOTO ALBUM (50) PHOTOGRAPHS",
    "category": "stationery",
    "price": 649,
    "mrp": 799,
    "paymentMode": "both",
    "badge": "🔥 Bestseller",
    "stock": 20,
    "desc": "PHOTO ALBUM PACK OF 50",
    "photos": [
      "images/products/photo-album-50-photographs-7403-1.webp"
    ],
    "image": "images/products/photo-album-50-photographs-7403-1.webp",
    "edition": "2026-2027",
    "contents": "50 PHOTOGRAPH PHOTO ALBUM"
  },
  {
    "id": "PRD-1795581956911",
    "name": "STAPLAR HP-45",
    "title": "STAPLAR HP-45",
    "category": "stationery",
    "price": 299,
    "mrp": 349,
    "paymentMode": "both",
    "badge": "📚 Board Exam 2026",
    "stock": 20,
    "desc": "Kangaro Hp-45 Heavy Duty Plier Stapler With Metal Body",
    "photos": [
      "images/products/staplar-hp-45-6911-1.webp",
      "images/products/staplar-hp-45-6911-2.webp",
      "images/products/staplar-hp-45-6911-3.webp"
    ],
    "image": "images/products/staplar-hp-45-6911-1.webp",
    "edition": "2026-2027",
    "contents": "1 HP-45 STAPLAR"
  },
  {
    "id": "PRD-1795582212389",
    "name": "HD-10D All Metal Stapler",
    "title": "HD-10D All Metal Stapler",
    "category": "stationery",
    "price": 99,
    "mrp": 129,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "Standard Stapler with Quick Loading Mechanism | Sturdy &",
    "photos": [
      "images/products/hd-10d-all-metal-stapler-2389-1.webp",
      "images/products/hd-10d-all-metal-stapler-2389-2.webp"
    ],
    "image": "images/products/hd-10d-all-metal-stapler-2389-1.webp",
    "edition": "2026-2027",
    "contents": "1 STAPLAR"
  },
  {
    "id": "PRD-1795584315974",
    "name": "LONG SINGLE-LINE COPIES (200+) PAGES PACK OF 12",
    "title": "LONG SINGLE-LINE COPIES (200+) PAGES PACK OF 12",
    "category": "school-copies",
    "price": 799,
    "mrp": 899,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "BUNDLE OF 12-LONG SINGLE LINE COPIES",
    "photos": [
      "images/products/long-single-line-copies-200-pages-pack-of-12-5974-1.webp"
    ],
    "image": "images/products/long-single-line-copies-200-pages-pack-of-12-5974-1.webp",
    "edition": "2026-2027",
    "contents": "12-LONG STUDENT SCHOOL COPY"
  },
  {
    "id": "PRD-1795584775732",
    "name": "DOUBLE SIDED TAPE",
    "title": "DOUBLE SIDED TAPE",
    "category": "stationery",
    "price": 49,
    "mrp": 99,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "EASY TO STICK&HOLD DOUBLE SIDED TAPE",
    "photos": [
      "images/products/double-sided-tape-5732-1.webp"
    ],
    "image": "images/products/double-sided-tape-5732-1.webp",
    "contents": "1 DOUBLE SIDED TAPE"
  },
  {
    "id": "PRD-1795584979082",
    "name": "WHITE BOARD MARKER AND DUSTER",
    "title": "WHITE BOARD MARKER AND DUSTER",
    "category": "stationery",
    "price": 129,
    "mrp": 149,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "SMOOTH MARKER AND DUSTER FOR WHITE BOARD",
    "photos": [
      "images/products/white-board-marker-and-duster-9082-1.webp"
    ],
    "image": "images/products/white-board-marker-and-duster-9082-1.webp",
    "contents": "PACK OF 1 WHITE BOARD MARKER AND DUSTER"
  },
  {
    "id": "PRD-1795585303230",
    "name": "JKBOSE-CLASS 8TH BOOK-SET",
    "title": "JKBOSE-CLASS 8TH BOOK-SET",
    "category": "school-books",
    "price": 1399,
    "mrp": 1599,
    "paymentMode": "both",
    "badge": "🔥 Bestseller",
    "stock": 20,
    "desc": "JKBOSE 8TH CLASS COMPLETE BOOK SET",
    "photos": [
      "images/products/jkbose-class-8th-book-set-3230-1.webp",
      "images/products/jkbose-class-8th-book-set-3230-2.webp",
      "images/products/jkbose-class-8th-book-set-3230-3.webp"
    ],
    "image": "images/products/jkbose-class-8th-book-set-3230-1.webp",
    "classLevel": "8",
    "board": "JKBOSE",
    "edition": "2026-2027",
    "contents": "SET OF CLASS 8TH BOOKS"
  },
  {
    "id": "PRD-1795585631405",
    "name": "6-FOUR-LINE COPIES",
    "title": "6-FOUR-LINE COPIES",
    "category": "school-copies",
    "price": 299,
    "mrp": 350,
    "paymentMode": "both",
    "badge": "🔥 Bestseller",
    "stock": 20,
    "desc": "HIGH CLASS GSM FOUR LINE COPIES SET OF 6",
    "photos": [
      "images/products/6-four-line-copies-1405-1.webp",
      "images/products/6-four-line-copies-1405-2.webp",
      "images/products/6-four-line-copies-1405-3.webp"
    ],
    "image": "images/products/6-four-line-copies-1405-1.webp",
    "edition": "2026-2027",
    "contents": "BUNDLE OF 6 FOUR LINE COPIES"
  },
  {
    "id": "PRD-1795594881775",
    "name": "CLASS 11TH HUMANITIES SPIRAL COPIES BUNDLE",
    "title": "CLASS 11TH HUMANITIES SPIRAL COPIES BUNDLE",
    "category": "school-copies",
    "price": 1299,
    "mrp": 1599,
    "paymentMode": "both",
    "badge": "📚 Board Exam 2026",
    "stock": 40,
    "desc": "SPIRAL BUNDLE OF NOTE BOOKS FOR CLASS 11TH HUMANITIES",
    "photos": [
      "images/products/class-11th-humanities-spiral-copies-bundle-1775-1.webp",
      "images/products/class-11th-humanities-spiral-copies-bundle-1775-2.webp"
    ],
    "image": "images/products/class-11th-humanities-spiral-copies-bundle-1775-1.webp",
    "classLevel": "11",
    "edition": "2026-2027",
    "contents": "BUNDLE OF SPIRAL NOTE BOOKS"
  },
  {
    "id": "PRD-1795614169387",
    "name": "NOORANI QAYIDA",
    "title": "NOORANI QAYIDA",
    "category": "academic",
    "price": 20,
    "mrp": 29,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "NOORANI QAYIDA BOOK",
    "photos": [
      "images/products/noorani-qayida-9387-1.webp",
      "images/products/noorani-qayida-9387-2.webp"
    ],
    "image": "images/products/noorani-qayida-9387-1.webp",
    "edition": "2027",
    "contents": "1 NOORANI QAYIDA BOOK"
  },
  {
    "id": "PRD-1795614437439",
    "name": "JKSSB CLASS IV (MTS AND SANITATION)",
    "title": "JKSSB CLASS IV (MTS AND SANITATION)",
    "category": "academic",
    "price": 299,
    "mrp": 399,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "JKSSB NOTES FOR CLASS IV EXAM",
    "photos": [
      "images/products/jkssb-class-iv-mts-and-sanitation-7439-1.webp",
      "images/products/jkssb-class-iv-mts-and-sanitation-7439-2.webp"
    ],
    "image": "images/products/jkssb-class-iv-mts-and-sanitation-7439-1.webp",
    "edition": "2026-2027",
    "contents": "1 NOTES FOR JKSSB CLASS IV (MTS & SANITATION)"
  },
  {
    "id": "PRD-1795614875973",
    "name": "CELLO COLOUR UP KARYONS",
    "title": "CELLO COLOUR UP KARYONS",
    "category": "stationery",
    "price": 49,
    "mrp": 69,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "16 karyons pack of one",
    "photos": [
      "images/products/cello-colour-up-karyons-5973-1.webp"
    ],
    "image": "images/products/cello-colour-up-karyons-5973-1.webp",
    "edition": "2026-2027",
    "contents": "1 pack of karyons"
  },
  {
    "id": "PRD-1795616915386",
    "name": "WATER COLOUR PENS",
    "title": "WATER COLOUR PENS",
    "category": "stationery",
    "price": 29,
    "mrp": 1,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "WATER COLOUR PENS SET OF 12 SHADES",
    "photos": [
      "images/products/water-colour-pens-5386-1.webp"
    ],
    "image": "images/products/water-colour-pens-5386-1.webp",
    "contents": "SET OF 12 SHADED COLOUR PENS"
  },
  {
    "id": "PRD-1795617536201",
    "name": "CUSTOMISE BIRTHDAY FRAME FOR GIFTS",
    "title": "CUSTOMISE BIRTHDAY FRAME FOR GIFTS",
    "category": "stationery",
    "price": 249,
    "mrp": 299,
    "paymentMode": "both",
    "badge": "⚡ Fast Dispatch",
    "stock": 20,
    "desc": "CUSTOMISE BIRTHDAY PHOTO-FRAME",
    "photos": [
      "images/products/customise-birthday-frame-for-gifts-6201-1.webp",
      "images/products/customise-birthday-frame-for-gifts-6201-2.webp"
    ],
    "image": "images/products/customise-birthday-frame-for-gifts-6201-1.webp",
    "edition": "2026-2027",
    "contents": "1 PHOTO-FRAME FOR BIRTHDAY GIFT"
  },
  {
    "id": "PRD-1795618093207",
    "name": "7 ROUND TRY-GRIP BRUSHES",
    "title": "7 ROUND TRY-GRIP BRUSHES",
    "category": "stationery",
    "price": 165,
    "mrp": 175,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "7 BUNDLE OF TRY-GRIP BRUSHES",
    "photos": [
      "images/products/7-round-try-grip-brushes-3207-1.webp",
      "images/products/7-round-try-grip-brushes-3207-2.webp",
      "images/products/7-round-try-grip-brushes-3207-3.webp"
    ],
    "image": "images/products/7-round-try-grip-brushes-3207-1.webp",
    "edition": "2026-2027",
    "contents": "7 round burshes"
  },
  {
    "id": "PRD-1795618920264",
    "name": "HAUSER GERMANY 10 COLOUR INK PENS",
    "title": "HAUSER GERMANY 10 COLOUR INK PENS",
    "category": "stationery",
    "price": 99,
    "mrp": 100,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "XtraOrdinary Pens for an extraordinary you!",
    "photos": [
      "images/products/hauser-germany-10-colour-ink-pens-0264-1.webp",
      "images/products/hauser-germany-10-colour-ink-pens-0264-2.webp",
      "images/products/hauser-germany-10-colour-ink-pens-0264-3.webp"
    ],
    "image": "images/products/hauser-germany-10-colour-ink-pens-0264-1.webp",
    "contents": "PACK OF 10 HAUSER COLOUR PENS"
  },
  {
    "id": "PRD-1795619218194",
    "name": "CELLO ROYAL FOUNTAIN PEN",
    "title": "CELLO ROYAL FOUNTAIN PEN",
    "category": "stationery",
    "price": 99,
    "mrp": 100,
    "paymentMode": "both",
    "badge": "✨ Featured",
    "stock": 20,
    "desc": "3 JUMBOO CARTRIDGES,FREE INK CONVERTER , STYLISH METAL CLIP..",
    "photos": [
      "images/products/cello-royal-fountain-pen-8194-1.webp",
      "images/products/cello-royal-fountain-pen-8194-2.webp",
      "images/products/cello-royal-fountain-pen-8194-3.webp"
    ],
    "image": "images/products/cello-royal-fountain-pen-8194-1.webp",
    "contents": "1 PACK OF FOUNTAIN PEN"
  },
  {
    "id": "PRD-1795619416750",
    "name": "APSARA STENO HB-PENCILS",
    "title": "APSARA STENO HB-PENCILS",
    "category": "stationery",
    "price": 56,
    "mrp": 60,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "SMOOTH APSARA STENO PENCILS",
    "photos": [
      "images/products/apsara-steno-hb-pencils-6750-1.webp",
      "images/products/apsara-steno-hb-pencils-6750-2.webp"
    ],
    "image": "images/products/apsara-steno-hb-pencils-6750-1.webp",
    "edition": "2026-2027",
    "contents": "1 APSARA PENCIL BOX"
  },
  {
    "id": "PRD-1795619606187",
    "name": "ODDY ROLLER PEN FREE INK SYSTEM",
    "title": "ODDY ROLLER PEN FREE INK SYSTEM",
    "category": "stationery",
    "price": 97,
    "mrp": 100,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "10 ROLLER PENS WITH INK SYSTEM",
    "photos": [
      "images/products/oddy-roller-pen-free-ink-system-6187-1.webp",
      "images/products/oddy-roller-pen-free-ink-system-6187-2.webp"
    ],
    "image": "images/products/oddy-roller-pen-free-ink-system-6187-1.webp",
    "edition": "2026-2027",
    "contents": "10 ODDY ROLLER PENS"
  },
  {
    "id": "PRD-1795620111714",
    "name": "FEVICRYL PASTEL ACRYLIC COLOURS",
    "title": "FEVICRYL PASTEL ACRYLIC COLOURS",
    "category": "stationery",
    "price": 145,
    "mrp": 180,
    "paymentMode": "both",
    "badge": "⚡ Fast Dispatch",
    "stock": 20,
    "desc": "6 COLOURS:- PEACH,YELLOW,MINT,LAVENDER,AQUA & PINK",
    "photos": [
      "images/products/fevicryl-pastel-acrylic-colours-1714-1.webp",
      "images/products/fevicryl-pastel-acrylic-colours-1714-2.webp",
      "images/products/fevicryl-pastel-acrylic-colours-1714-3.webp"
    ],
    "image": "images/products/fevicryl-pastel-acrylic-colours-1714-1.webp",
    "contents": "6 SHADES OF PASTEL ACRYLIC COLOURS"
  },
  {
    "id": "PRD-1795620386367",
    "name": "DOMS MODELLING DOUGH 10-SHADES",
    "title": "DOMS MODELLING DOUGH 10-SHADES",
    "category": "stationery",
    "price": 80,
    "mrp": 85,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "DOUGH 10 SHADES DOMS",
    "photos": [
      "images/products/doms-modelling-dough-10-shades-6367-1.webp",
      "images/products/doms-modelling-dough-10-shades-6367-2.webp",
      "images/products/doms-modelling-dough-10-shades-6367-3.webp"
    ],
    "image": "images/products/doms-modelling-dough-10-shades-6367-1.webp",
    "contents": "10 SHADED DOUGH PACK OF 1"
  },
  {
    "id": "PRD-1795620825826",
    "name": "CLASSMATE GEOMETRY BOX (DELUXE PACK)",
    "title": "CLASSMATE GEOMETRY BOX (DELUXE PACK)",
    "category": "stationery",
    "price": 369,
    "mrp": 400,
    "paymentMode": "both",
    "badge": "🔥 Bestseller",
    "stock": 20,
    "desc": "MATHAMETICAL DRAWING INSTRUMENTS INCLUDING PEN PENCIL",
    "photos": [
      "images/products/classmate-geometry-box-5826-1.webp",
      "images/products/classmate-geometry-box-5826-2.webp",
      "images/products/classmate-geometry-box-5826-3.webp"
    ],
    "image": "images/products/classmate-geometry-box-5826-1.webp",
    "edition": "2027",
    "contents": "SPECTRA CLASSMATE GEOMETRY BOX"
  },
  {
    "id": "PRD-1795620958446",
    "name": "MILAN DELUXE ACCOUNTS BOOK",
    "title": "MILAN DELUXE ACCOUNTS BOOK",
    "category": "school-copies",
    "price": 349,
    "mrp": 399,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "ACCOUNTS BOOK/ ATTENDANCE REGISTER BOOK",
    "photos": [
      "images/products/milan-deluxe-accounts-book-8446-1.webp",
      "images/products/milan-deluxe-accounts-book-8446-2.webp"
    ],
    "image": "images/products/milan-deluxe-accounts-book-8446-1.webp",
    "contents": "1 ACCOUNTS BOOK"
  },
  {
    "id": "PRD-1795621134340",
    "name": "GEOMETRY BOX",
    "title": "GEOMETRY BOX",
    "category": "stationery",
    "price": 199,
    "mrp": 219,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "ODDY GEOMETRY, METHAMETIICAL TOOL",
    "photos": [
      "images/products/geometry-box-4340-1.webp",
      "images/products/geometry-box-4340-2.webp"
    ],
    "image": "images/products/geometry-box-4340-1.webp",
    "contents": "1 ODDY GEOMETRY BOX"
  },
  {
    "id": "PRD-1795621348867",
    "name": "CALLIGRAPHY DUAL TIP BRUSH PEN",
    "title": "CALLIGRAPHY DUAL TIP BRUSH PEN",
    "category": "stationery",
    "price": 243,
    "mrp": 250,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "ART OF CREATIVITY CALLIGRAPHY BRUSHES",
    "photos": [
      "images/products/calligraphy-dual-tip-brush-pen-8867-1.webp",
      "images/products/calligraphy-dual-tip-brush-pen-8867-2.webp",
      "images/products/calligraphy-dual-tip-brush-pen-8867-3.webp"
    ],
    "image": "images/products/calligraphy-dual-tip-brush-pen-8867-1.webp"
  },
  {
    "id": "PRD-1795621546025",
    "name": "NURSING FOUNDATION (2ND-EDITION)",
    "title": "NURSING FOUNDATION (2ND-EDITION)",
    "category": "academic",
    "price": 1399,
    "mrp": 1450,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "I&II 2nd-EDITION TEXTBOOK FOR NURSING FOUNDATION",
    "photos": [
      "images/products/nursing-foundation-2nd-edition-6025-1.webp",
      "images/products/nursing-foundation-2nd-edition-6025-2.webp",
      "images/products/nursing-foundation-2nd-edition-6025-3.webp"
    ],
    "image": "images/products/nursing-foundation-2nd-edition-6025-1.webp",
    "edition": "2026-2027",
    "contents": "NURSING FOUNDATION"
  },
  {
    "id": "PRD-1795622012642",
    "name": "SCIENCE RAFERANCE FOR 1OTH JKBOSE",
    "title": "SCIENCE RAFERANCE FOR 1OTH JKBOSE",
    "category": "school-books",
    "price": 380,
    "mrp": 400,
    "paymentMode": "both",
    "badge": "🔥 Bestseller",
    "stock": 20,
    "desc": "COMPLETE PHY,CH,BIO RAFERANCE FOR JKBOSE CLASS 10TH",
    "photos": [
      "images/products/science-raferance-for-1oth-jkbose-2642-1.webp",
      "images/products/science-raferance-for-1oth-jkbose-2642-2.webp"
    ],
    "image": "images/products/science-raferance-for-1oth-jkbose-2642-1.webp",
    "classLevel": "10",
    "board": "JKBOSE",
    "subject": "SCIENCE",
    "edition": "2026-2027",
    "contents": "1 SCIENCE REFERENCE FOR CLASS 10TH"
  },
  {
    "id": "PRD-1795622121485",
    "name": "SCRAP BOOK",
    "title": "SCRAP BOOK",
    "category": "stationery",
    "price": 45,
    "mrp": 48,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "CLASSMATE SMOOTH COLOURED SCRAP BOOK",
    "photos": [
      "images/products/scrap-book-1485-1.webp",
      "images/products/scrap-book-1485-2.webp"
    ],
    "image": "images/products/scrap-book-1485-1.webp",
    "edition": "2026-2027",
    "contents": "1 CLASSMATE SCRAP BOOK"
  },
  {
    "id": "PRD-1795622265907",
    "name": "BEST WISHES PAPER",
    "title": "BEST WISHES PAPER",
    "category": "stationery",
    "price": 39,
    "mrp": 22,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "BEST WISHES PAPER SET OF 2 (RANDOM COLOUR)",
    "photos": [
      "images/products/best-wishes-paper-5907-1.webp",
      "images/products/best-wishes-paper-5907-2.webp"
    ],
    "image": "images/products/best-wishes-paper-5907-1.webp",
    "edition": "2026-2027",
    "contents": "2 BEST WISHES PAPER"
  },
  {
    "id": "PRD-1795622400010",
    "name": "CALCULATOR PINK CT888C",
    "title": "CALCULATOR PINK CT888C",
    "category": "stationery",
    "price": 149,
    "mrp": 199,
    "paymentMode": "both",
    "badge": "✨ Fresh Stock",
    "stock": 20,
    "desc": "1 CALCULATOR FOR MATHS PINK IN COLOUR",
    "photos": [
      "images/products/calculator-pink-ct888c-0010-1.webp",
      "images/products/calculator-pink-ct888c-0010-2.webp"
    ],
    "image": "images/products/calculator-pink-ct888c-0010-1.webp",
    "edition": "2026-2027",
    "contents": "1 CALCULATOR"
  },
  {
    "id": "PRD-1795463077415",
    "name": "Customisable Scrapbook Collage Photo Frame (A4 / 8x12 Inch, Black Frame)",
    "title": "Customisable Scrapbook Collage Photo Frame (A4 / 8x12 Inch, Black Frame)",
    "category": "stationery",
    "price": 299,
    "mrp": 499,
    "paymentMode": "both",
    "badge": "✨ Custom Gift",
    "stock": 25,
    "desc": "Customisable Scrapbook Collage Photo Frame (A4 / 8x12 Inch, Black Frame) - Turn your favourite memories into a personalised aesthetic keepsake.",
    "photos": [
      "images/products/customisable-scrapbook-collage-photo-frame-7415-1.webp",
      "images/products/customisable-scrapbook-collage-photo-frame-7415-2.webp",
      "images/products/customisable-scrapbook-collage-photo-frame-7415-3.webp"
    ],
    "image": "images/products/customisable-scrapbook-collage-photo-frame-7415-1.webp"
  },
  {
    "id": "PRD-1795715155408",
    "name": "MEDICAL-11TH ALL-IN-ONE SESSION STARTER COMBO KIT + FREE DIGITAL LIGHTNING CALLIGRAPHY FRAME",
    "title": "MEDICAL-11TH ALL-IN-ONE SESSION STARTER COMBO KIT + FREE DIGITAL LIGHTNING CALLIGRAPHY FRAME",
    "category": "school-books",
    "price": 2419,
    "mrp": 3299,
    "paymentMode": "both",
    "deliveryMode": "free",
    "freeDelivery": true,
    "deliveryCharge": 0,
    "badge": "✨ Combo Kit",
    "stock": 20,
    "classLevel": "11",
    "board": "JKBOSE",
    "desc": "This combo pack contains:-\nClass 11th book (MEDICAL-BOOK-SET), Spiral-Copies(pack of 5), Diary, Stack of sticky notes, pens (4), Pencil, sharpener, eraser, Highlighter-Pack, Geometry, Long-Scale,",
    "photos": [
      "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/special-11th-all-in-one-combo-2999.webp?v=1795805652"
    ],
    "image": "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/special-11th-all-in-one-combo-2999.webp?v=1795805652"
  },
  {
    "id": "PRD-1795717172378",
    "name": "SPECIAL 11TH (HUMANITIES) ALL-IN-ONE SESSION STARTER COMBO (BUNDLE) + Free Digital Calligraphy Customised Frame",
    "title": "SPECIAL 11TH (HUMANITIES) ALL-IN-ONE SESSION STARTER COMBO (BUNDLE) + Free Digital Calligraphy Customised Frame",
    "category": "school-books",
    "price": 2199,
    "mrp": 2499,
    "paymentMode": "both",
    "deliveryMode": "free",
    "freeDelivery": true,
    "deliveryCharge": 0,
    "badge": "✨ Arts Combo",
    "stock": 20,
    "classLevel": "11",
    "board": "JKBOSE",
    "desc": "This combo pack contains:-\nClass 12th book set, Spiral-Copies(pack of 5), Diary, Stack of sticky notes, pens (4), Pencil, sharpener, eraser, Highlighter-Pack...",
    "photos": [
      "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/Gemini_Generated_Image_m3jaupm3jaupm3ja.png?v=1796202204"
    ],
    "image": "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/Gemini_Generated_Image_m3jaupm3jaupm3ja.png?v=1796202204"
  },
  {
    "id": "PRD-1795717801573",
    "name": "SPECIAL 12TH (HUMANITIES) ALL-IN-ONE SESSION STARTER COMBO (BUNDLE) + Free Digital Calligraphy Customised Frame",
    "title": "SPECIAL 12TH (HUMANITIES) ALL-IN-ONE SESSION STARTER COMBO (BUNDLE) + Free Digital Calligraphy Customised Frame",
    "category": "school-books",
    "price": 2429,
    "mrp": 2699,
    "paymentMode": "both",
    "deliveryMode": "free",
    "freeDelivery": true,
    "deliveryCharge": 0,
    "badge": "✨ Combo Kit",
    "stock": 20,
    "classLevel": "12",
    "board": "JKBOSE",
    "desc": "This combo pack contains:-\nClass 12th book set, Spiral-Copies(pack of 5), Diary, Stack of sticky notes, pens (4), Pencil, sharpener, eraser, Highlighter-Pack...",
    "photos": [
      "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/Gemini_Generated_Image_5j85kn5j85kn5j85_1.png?v=1796203576"
    ],
    "image": "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/Gemini_Generated_Image_5j85kn5j85kn5j85_1.png?v=1796203576"
  },
  {
    "id": "PRD-1795719643222",
    "name": "MEDICAL 12TH ALL-IN-ONE SESSION STARTER COMBO (BUNDLE) + Free Digital Calligraphy Customised Frame",
    "title": "MEDICAL 12TH ALL-IN-ONE SESSION STARTER COMBO (BUNDLE) + Free Digital Calligraphy Customised Frame",
    "category": "school-books",
    "price": 2415,
    "mrp": 3299,
    "paymentMode": "both",
    "deliveryMode": "free",
    "freeDelivery": true,
    "deliveryCharge": 0,
    "badge": "✨ Full Bundle",
    "stock": 20,
    "classLevel": "12",
    "board": "JKBOSE",
    "desc": "This combo pack contains:-\nClass 12th book (MEDICAL-BOOK-SET), Spiral-Copies(pack of 5), Diary, Stack of sticky notes, pens (4), Pencil, sharpener, eraser, Highlighter-Pack, Geometry, Long-Scale,",
    "photos": [
      "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/Gemini_Generated_Image_43xcwh43xcwh43xc.png?v=1796205407"
    ],
    "image": "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/Gemini_Generated_Image_43xcwh43xcwh43xc.png?v=1796205407"
  },
  {
    "id": "PRD-1795722354041",
    "name": "SPECIAL 10TH ALL-IN-ONE SESSION STARTER COMBO",
    "title": "SPECIAL 10TH ALL-IN-ONE SESSION STARTER COMBO",
    "category": "school-books",
    "price": 2799,
    "mrp": 3499,
    "paymentMode": "both",
    "deliveryMode": "free",
    "freeDelivery": true,
    "deliveryCharge": 0,
    "badge": "✨ Combo Kit",
    "stock": 20,
    "classLevel": "10",
    "board": "JKBOSE",
    "desc": "ALL SET OF SESSION STARTER FOR CLASS 10TH",
    "photos": [
      "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/special-10th-all-in-one-combo-3239.webp?v=1795805655"
    ],
    "image": "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/special-10th-all-in-one-combo-3239.webp?v=1795805655"
  }
].map(product => ({ paymentMode: 'both', ...product }));

const CANONICAL_PRODUCT_IDS = new Set(DEFAULT_PUBLISHED_PRODUCTS.map(p => String(p.id)));
const CANONICAL_PRODUCT_NAMES = new Set(DEFAULT_PUBLISHED_PRODUCTS.map(p => normalizeCatalogIdentity(p.name || p.title)));

function isPlaceholderProductImage(src) {
  const clean = String(src || '').trim();
  if (!clean || clean === 'images/logo-app.png' || clean === 'images/icon.svg') return true;
  if (clean.startsWith('data:image')) {
    return clean.length < 64 || !clean.includes(';base64,');
  }
  return false;
}

function getImageSignature(src) {
  const s = String(src || '');
  if (s.length <= 120) return s;
  return `${s.length}:${s.slice(0, 32)}:${s.slice(-24)}`;
}

function resolveBestProductMedia(existing, incoming) {
  const exPhotos = Array.isArray(existing?.photos) ? existing.photos.filter(p => !isPlaceholderProductImage(p)) : [];
  const exImg = !isPlaceholderProductImage(existing?.image) ? existing.image : (exPhotos[0] || '');
  const inPhotos = Array.isArray(incoming?.photos) ? incoming.photos.filter(p => !isPlaceholderProductImage(p)) : [];
  const inImg = !isPlaceholderProductImage(incoming?.image) ? incoming.image : (inPhotos[0] || '');

  // If incoming has a real non-placeholder photo and either existing has none or incoming is newer
  const exTime = Number(existing?.updatedAt || 0);
  const inTime = Number(incoming?.updatedAt || 0);
  if (inImg && (!exImg || inTime > exTime)) {
    const photos = inPhotos.length ? inPhotos : [inImg];
    return { photos, image: photos[0], allImages: photos };
  }
  if (exImg) {
    const photos = exPhotos.length ? exPhotos : [exImg];
    return { photos, image: photos[0], allImages: photos };
  }
  return { photos: ['images/logo-app.png'], image: 'images/logo-app.png', allImages: ['images/logo-app.png'] };
}

function persistCustomProductsCache(products) {
  const list = (Array.isArray(products) ? products : []).filter(cp =>
    cp && !isDeletedCatalogProduct(cp) && !CANONICAL_PRODUCT_IDS.has(String(cp.id || ''))
  );
  try {
    localStorage.setItem('jk_custom_products', JSON.stringify(list));
  } catch (e) {
    // On quota pressure, keep primary photo for each product rather than replacing with logo-app.png
    try {
      const compact = list.map(cp => {
        const firstPhoto = (Array.isArray(cp.photos) && cp.photos.find(p => !isPlaceholderProductImage(p))) || cp.image;
        const cleanPhoto = !isPlaceholderProductImage(firstPhoto) ? firstPhoto : 'images/logo-app.png';
        return { ...cp, photos: [cleanPhoto], image: cleanPhoto, allImages: [cleanPhoto] };
      });
      localStorage.setItem('jk_custom_products', JSON.stringify(compact));
    } catch (e2) {
      console.warn('Storage quota warning on jk_custom_products:', e2);
    }
  }
}

function mergeProductPreservingCanonical(existing, incoming) {
  if (!existing) return incoming;
  const exId = String(existing.id || existing.productId || '');
  // Never let stale cache/sheet/Firestore rows overwrite canonical local product images or titles,
  // but allow explicit paymentMode, category, or newer real-photo edits from Seller Panel to update live.
  if (CANONICAL_PRODUCT_IDS.has(exId)) {
    let next = existing;
    const hasExplicitPaymentUpdate = incoming && ['both', 'cod', 'prepaid'].includes(incoming.paymentMode) &&
      (incoming.paymentMode === 'prepaid' || Number(incoming.paymentModeUpdatedAt || 0) > 0);
    if (hasExplicitPaymentUpdate && existing.paymentMode !== incoming.paymentMode) {
      next = { ...next, paymentMode: incoming.paymentMode, paymentModeUpdatedAt: incoming.paymentModeUpdatedAt || Date.now() };
    }
    if (incoming && Number(incoming.updatedAt || 0) > 1796320000000) {
      const updatedTitle = (incoming.title || incoming.name || '').trim();
      const updatedDesc = (incoming.desc || incoming.description || '').trim();
      const updatedPrice = Number(incoming.price);
      const updatedMrp = Number(incoming.mrp);
      next = {
        ...next,
        ...(updatedTitle ? { name: updatedTitle, title: updatedTitle } : {}),
        ...(updatedDesc ? { desc: updatedDesc, description: updatedDesc } : {}),
        ...(Number.isFinite(updatedPrice) && updatedPrice > 0 ? { price: updatedPrice } : {}),
        ...(Number.isFinite(updatedMrp) && updatedMrp > 0 ? { mrp: updatedMrp } : {}),
        ...(incoming.category ? { category: incoming.category } : {}),
        ...(incoming.deliveryMode ? { deliveryMode: incoming.deliveryMode, freeDelivery: Boolean(incoming.freeDelivery), deliveryCharge: incoming.deliveryCharge ?? null } : {}),
        updatedAt: incoming.updatedAt
      };
      const media = resolveBestProductMedia(next, incoming);
      next = { ...next, ...media };
    }
    return next;
  }

  // For uploaded/non-canonical products: never let placeholder logo-app.png overwrite a real photo
  const media = resolveBestProductMedia(existing, incoming);
  return { ...existing, ...incoming, ...media };
}

function isGeneralAcademicPhysicalEducationProduct(product) {
  // Never hide Physical Education books/notes added by the seller (only test PRD-1794728727207 is hidden by ID)
  return false;
}

let activeSchoolBooksClass = 'all';
let CUSTOM_PRODUCTS = [...DEFAULT_PUBLISHED_PRODUCTS];
let ownerUploadedPhotos = [null, null, null, null];

// Initialize and load custom products safely (canonical DEFAULT_PUBLISHED_PRODUCTS are always preserved intact)
try {
  purgeDeletedCatalogCache();
  let initialProducts = [...DEFAULT_PUBLISHED_PRODUCTS];
  const mergeCachedProduct = p => {
    if (!p || (!p.name && !p.title) || isDeletedCatalogProduct(p)) return;
    const productId = String(p.id || p.productId || '').trim();
    const normName = normalizeCatalogIdentity(p.name || p.title);
    const isCanonicalMatch = CANONICAL_PRODUCT_IDS.has(productId) || (!productId && CANONICAL_PRODUCT_NAMES.has(normName));
    if (isCanonicalMatch) {
      const idx = initialProducts.findIndex(item =>
        (productId && String(item.id || item.productId || '') === productId) ||
        (!productId && normalizeCatalogIdentity(item.name || item.title) === normName)
      );
      if (idx >= 0) {
        initialProducts[idx] = mergeProductPreservingCanonical(initialProducts[idx], p);
      }
      return; // Keep canonical local images/titles intact while honoring explicit payment mode edits
    }
    const existingIndex = initialProducts.findIndex(item =>
      (productId && String(item.id || item.productId || '') === productId) ||
      (!productId && normalizeCatalogIdentity(item.name || item.title) === normName)
    );
    if (existingIndex >= 0) {
      initialProducts[existingIndex] = mergeProductPreservingCanonical(initialProducts[existingIndex], p);
    } else {
      initialProducts.push(p);
    }
  };
  const cachedProducts = localStorage.getItem('jk_custom_products');
  if (cachedProducts) {
    try {
      const parsed = JSON.parse(cachedProducts);
      if (Array.isArray(parsed)) {
        parsed.forEach(mergeCachedProduct);
      }
    } catch(e) {}
  }
  const uploadedCat = localStorage.getItem('jk_uploaded_catalog');
  if (uploadedCat) {
    try {
      const parsedCat = JSON.parse(uploadedCat);
      if (Array.isArray(parsedCat)) {
        parsedCat.forEach(mergeCachedProduct);
      }
    } catch(e) {}
  }
  // Exclude boutique resin art items from the regular study store (they belong on art.jkstudyhub.online)
  CUSTOM_PRODUCTS = initialProducts.filter(p =>
    p.category !== 'resin' &&
    !String(p.id).startsWith('PRD-RESIN-') &&
    !isGeneralAcademicPhysicalEducationProduct(p) &&
    !isDeletedCatalogProduct(p)
  );
  registerAllCustomProducts(CUSTOM_PRODUCTS);
  renderDynamicStoreProducts();
} catch (e) {
  console.warn("Could not parse cached custom products:", e);
}

function registerAllCustomProducts(products) {
  if (!Array.isArray(products)) return;
  products.forEach(p => registerCustomProductInCatalogs(p));
}

function registerCustomProductInCatalogs(p) {
  if (!p || (!p.name && !p.title) || isDeletedCatalogProduct(p) || isGeneralAcademicPhysicalEducationProduct(p)) return;
  if (p.category === 'resin' || String(p.id).startsWith('PRD-RESIN-')) return;
  const prodName = p.name || p.title;
  p.name = prodName;
  p.title = prodName;
  const mainPhoto = (p.photos && p.photos[0]) || p.image || 'images/logo-app.png';
  const allPhotos = (p.photos && p.photos.length > 0) ? p.photos : [mainPhoto];
  const price = Number(p.price) || 0;
  const mrp = Number(p.mrp) || Math.round(price * 1.35);

  // Register in PRODUCT_CATALOG
  if (typeof PRODUCT_CATALOG !== 'undefined') {
    PRODUCT_CATALOG[prodName] = {
      author: p.author || '',
      mrp: mrp,
      price: price,
      category: p.category || 'books',
      paymentMode: p.paymentMode === 'prepaid' ? 'prepaid' : (p.paymentMode === 'cod' ? 'cod' : 'both'),
      deliveryMode: p.deliveryMode || (p.freeDelivery ? 'free' : 'standard'),
      freeDelivery: Boolean(p.freeDelivery || p.deliveryMode === 'free' || p.deliveryCharge === 0),
      deliveryCharge: (p.deliveryCharge !== undefined && p.deliveryCharge !== null && p.deliveryCharge !== '') ? Number(p.deliveryCharge) : null,
      badge: p.badge || 'Fresh Stock',
      image: mainPhoto,
      images: allPhotos,
      desc: p.desc || p.description || '',
      classLevel: p.classLevel || '',
      board: p.board || '',
      subject: p.subject || '',
      edition: p.edition || '',
      contents: p.contents || '',
      specs: p.specs || {}
    };
  }

  // Register in BOOK_CATALOG_DATA
  if (typeof BOOK_CATALOG_DATA !== 'undefined') {
    const existingIdx = BOOK_CATALOG_DATA.findIndex(b => b.name === prodName);
    const entry = {
      name: prodName,
      author: p.author || '',
      mrp: mrp,
      price: price,
      category: p.category || 'books',
      paymentMode: p.paymentMode === 'prepaid' ? 'prepaid' : (p.paymentMode === 'cod' ? 'cod' : 'both'),
      deliveryMode: p.deliveryMode || (p.freeDelivery ? 'free' : 'standard'),
      freeDelivery: Boolean(p.freeDelivery || p.deliveryMode === 'free' || p.deliveryCharge === 0),
      deliveryCharge: (p.deliveryCharge !== undefined && p.deliveryCharge !== null && p.deliveryCharge !== '') ? Number(p.deliveryCharge) : null,
      badge: p.badge || 'Fresh Stock',
      desc: p.desc || p.description || '',
      photos: allPhotos,
      allImages: allPhotos,
      dimSvg: allPhotos[allPhotos.length - 1] || mainPhoto,
      classLevel: p.classLevel || '',
      board: p.board || '',
      subject: p.subject || '',
      edition: p.edition || '',
      contents: p.contents || '',
      length: p.length || '',
      width: p.width || '',
      thickness: p.thickness || '',
      pages: p.pages || '',
      paper: p.paper || ''
    };
    if (existingIdx >= 0) {
      BOOK_CATALOG_DATA[existingIdx] = entry;
    } else {
      BOOK_CATALOG_DATA.unshift(entry);
    }
  }
}

// Client-side HTML5 Canvas Photo Compression
function compressOwnerImageFile(file, maxWidth = 800, maxHeight = 1000, quality = 0.8) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error("No file provided"));
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Convert to lightweight data URL (jpeg at 0.8 quality keeps size < 90KB)
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Handle Photo Selected in slot (1..4)
async function handleOwnerPhotoSelected(event, slotNum) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  try {
    const previewImg = document.getElementById(`slotPreview${slotNum}`);
    const placeholder = document.getElementById(`slotPlaceholder${slotNum}`);
    const removeBtn = document.getElementById(`slotRemove${slotNum}`);

    if (placeholder) {
      placeholder.innerHTML = `<i class="fa-solid fa-spinner fa-spin" style="font-size:22px; color:#2563eb;"></i><span style="font-size:11px; color:#2563eb; font-weight:700;">Compressing...</span>`;
    }

    const compressedDataUrl = await compressOwnerImageFile(file, 800, 1000, 0.8);
    ownerUploadedPhotos[slotNum - 1] = compressedDataUrl;

    if (placeholder) placeholder.style.display = 'none';
    if (previewImg) {
      previewImg.src = compressedDataUrl;
      previewImg.style.display = 'block';
    }
    if (removeBtn) removeBtn.style.display = 'flex';

    if (typeof showToast === 'function') {
      showToast(`📸 Photo ${slotNum} uploaded and optimized!`);
    }
  } catch (err) {
    console.error("Photo compression failed:", err);
    if (typeof showToast === 'function') {
      showToast("❌ Could not process image. Please try another photo.");
    }
  }
}

// Remove Photo from slot
function removeOwnerPhoto(event, slotNum) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  ownerUploadedPhotos[slotNum - 1] = null;

  const fileInput = document.getElementById(`ownerPhotoInput${slotNum}`);
  if (fileInput) fileInput.value = '';

  const previewImg = document.getElementById(`slotPreview${slotNum}`);
  const placeholder = document.getElementById(`slotPlaceholder${slotNum}`);
  const removeBtn = document.getElementById(`slotRemove${slotNum}`);

  if (previewImg) {
    previewImg.src = '';
    previewImg.style.display = 'none';
  }
  if (removeBtn) removeBtn.style.display = 'none';
  if (placeholder) {
    placeholder.style.display = 'flex';
    placeholder.innerHTML = `
      <i class="fa-solid fa-cloud-arrow-up" style="font-size: 24px; color: #94a3b8; margin-bottom: 6px;"></i>
      <span style="font-size: 11.5px; font-weight: 700; color: #475569;">${slotNum === 1 ? 'Photo 1 (Cover)*' : `Photo ${slotNum}`}</span>
      <span style="font-size: 10px; color: #94a3b8;">${slotNum === 1 ? 'Click to upload' : 'Optional'}</span>
    `;
  }
}

// Upload photo to free reliable CDN (ImgBB + FreeImage.host fallback) with timeout
async function uploadPhotoToCdn(photoDataUrl) {
  if (!photoDataUrl || !photoDataUrl.startsWith('data:')) {
    return photoDataUrl; // Already a URL or empty
  }
  
  const base64Data = photoDataUrl.split(',')[1];
  if (!base64Data) return photoDataUrl;

  // Helper with 6-second timeout
  const fetchWithTimeout = (url, options, timeout = 6000) => {
    return Promise.race([
      fetch(url, options),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Upload timeout')), timeout))
    ]);
  };

  // Primary: FreeImage.host
  try {
    const formData = new FormData();
    formData.append('key', '6d207e02198a847aa98d0a2a901485a5');
    formData.append('action', 'upload');
    formData.append('source', base64Data);
    formData.append('format', 'json');

    const response = await fetchWithTimeout('https://freeimage.host/api/1/upload', {
      method: 'POST',
      body: formData
    }, 6000);
    const result = await response.json();
    if (result && result.status_code === 200 && result.image && result.image.url) {
      return result.image.url;
    }
  } catch (err) {
    console.warn("Primary CDN photo upload notice:", err);
  }

  // Secondary: ImgBB Public API Fallback
  try {
    const bbForm = new FormData();
    bbForm.append('image', base64Data);
    const bbRes = await fetchWithTimeout('https://api.imgbb.com/1/upload?key=52bf46960d70b80f74fb060411a0cb79', {
      method: 'POST',
      body: bbForm
    }, 6000);
    const bbData = await bbRes.json();
    if (bbData && bbData.data && (bbData.data.url || bbData.data.display_url)) {
      return bbData.data.url || bbData.data.display_url;
    }
  } catch (err) {
    console.warn("Secondary CDN photo upload notice:", err);
  }

  return photoDataUrl;
}

// Handle Add Product Submit
async function handleOwnerProductSubmit(event) {
  if (event) event.preventDefault();

  // Verify Owner Authority
  const user = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
  const isOwner = (typeof isStrictStoreOwner === 'function') && isStrictStoreOwner(user);

  if (!isOwner) {
    if (typeof showToast === 'function') {
      showToast("⛔ Only verified store owners have authority to add products.");
    }
    return;
  }

  // Cover photo required
  if (!ownerUploadedPhotos[0]) {
    if (typeof showToast === 'function') {
      showToast("⚠️ Please upload at least Photo 1 (Front Cover) for the product.");
    }
    const slot1 = document.getElementById('slot-1');
    if (slot1) slot1.scrollIntoView({ behavior: 'smooth' });
    return;
  }

  const title = (document.getElementById('ownerProdTitle')?.value || '').trim();
  const category = document.getElementById('ownerProdCategory')?.value || 'books';
  const price = parseFloat(document.getElementById('ownerProdPrice')?.value) || 0;
  const mrpInput = document.getElementById('ownerProdMrp')?.value;
  const mrp = mrpInput ? parseFloat(mrpInput) : Math.round(price * 1.35);
  const badge = (document.getElementById('ownerProdBadge')?.value || '').trim() || 'Fresh Stock';
  const desc = (document.getElementById('ownerProdDesc')?.value || '').trim();

  if (!title || price <= 0 || !desc) {
    if (typeof showToast === 'function') {
      showToast("⚠️ Please fill in all required fields (Title, Price, Description).");
    }
    return;
  }

  const btnPublish = document.getElementById('btnPublishProduct');
  const originalBtnText = btnPublish ? btnPublish.innerHTML : '';
  if (btnPublish) {
    btnPublish.disabled = true;
    btnPublish.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Uploading Photos & Publishing...`;
  }

  const prodId = 'PRD-' + Date.now();
  
  // Upload photos to CDN for universal loading across all student devices
  const rawPhotos = ownerUploadedPhotos.filter(p => !!p);
  const cdnPhotos = [];
  for (let i = 0; i < rawPhotos.length; i++) {
    try {
      const cdnUrl = await uploadPhotoToCdn(rawPhotos[i]);
      cdnPhotos.push(cdnUrl);
    } catch(e) {
      cdnPhotos.push(rawPhotos[i]);
    }
  }

  const photosArray = cdnPhotos.length > 0 ? cdnPhotos : rawPhotos;

  const newProduct = {
    id: prodId,
    productId: prodId,
    name: title,
    title: title,
    category: category,
    price: price,
    mrp: mrp,
    badge: badge,
    desc: desc,
    description: desc,
    photos: photosArray,
    image: photosArray[0] || 'images/logo-app.png',
    allImages: photosArray,
    status: 'Active',
    timestamp: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
  };

  // 1. Immediately prepend to local state & localStorage (Lightweight to prevent QuotaExceededError)
  CUSTOM_PRODUCTS = CUSTOM_PRODUCTS.filter(p => (p.productId || p.id) !== prodId && (p.name || p.title) !== title);
  CUSTOM_PRODUCTS.unshift(newProduct);
  try {
    const customOnly = CUSTOM_PRODUCTS.filter(p => !CANONICAL_PRODUCT_IDS.has(String(p.id || p.productId || '')));
    const lightweightList = customOnly.map(p => ({
      ...p,
      photos: Array.isArray(p.photos) && p.photos.length > 0 ? [p.photos[0]] : [p.image || 'images/logo-app.png'],
      allImages: Array.isArray(p.allImages) && p.allImages.length > 0 ? [p.allImages[0]] : [p.image || 'images/logo-app.png']
    })).slice(0, 100);
    localStorage.setItem('jk_custom_products', JSON.stringify(lightweightList));
  } catch (e) {
    try {
      const customOnly = CUSTOM_PRODUCTS.filter(p => !CANONICAL_PRODUCT_IDS.has(String(p.id || p.productId || '')));
      const smallList = customOnly.slice(0, 25).map(p => ({
        ...p,
        photos: [p.image || 'images/logo-app.png'],
        allImages: [p.image || 'images/logo-app.png']
      }));
      localStorage.setItem('jk_custom_products', JSON.stringify(smallList));
    } catch(err2) {
      console.warn("Storage quota warning on jk_custom_products:", err2);
    }
  }

  // 2. Register into catalog structures
  registerCustomProductInCatalogs(newProduct);

  // 3. Render in storefront & owner dashboard
  renderDynamicStoreProducts();
  renderOwnerProductList();
  const searchInput = document.getElementById('storeSearchInput');
  if (typeof handleStoreLiveSearch === 'function') {
    handleStoreLiveSearch(searchInput ? searchInput.value : '');
  }

  // 4. Dispatch to Google Apps Script / Google Sheet (Clean add_product action ONLY, never a fake order!)
  try {
    const endpoint = typeof SCRIPT_URL !== 'undefined' ? SCRIPT_URL : 'https://script.google.com/macros/s/AKfycbw2onZMdMGJ2Z3Hzgr35yZUo-fl1UYNU5X-a9RS5EeXwKg86xBc0u6Tm3bk4fsOXd5rPA/exec';
    
    // Standard add_product
    const postData = new URLSearchParams();
    postData.append('action', 'add_product');
    postData.append('product_id', prodId);
    postData.append('title', title);
    postData.append('category', category);
    postData.append('price', String(price));
    postData.append('mrp', String(mrp));
    postData.append('badge', badge);
    postData.append('description', desc);
    postData.append('photo1', photosArray[0] || '');
    postData.append('photo2', photosArray[1] || '');
    postData.append('photo3', photosArray[2] || '');
    postData.append('photo4', photosArray[3] || '');
    postData.append('status', 'Active');
    postData.append('uploader', (user && (user.email || user.phoneNumber)) || 'sahilzahoor');

    fetch(endpoint, {
      method: 'POST',
      body: postData,
      mode: 'no-cors'
    }).catch(err => console.warn("Background product sync:", err));
  } catch (err) {
    console.warn("Sheet post error:", err);
  }

  // 5. Reset form and photo slots
  const form = document.getElementById('ownerAddProductForm');
  if (form) form.reset();
  for (let s = 1; s <= 4; s++) {
    removeOwnerPhoto(null, s);
  }

  if (btnPublish) {
    btnPublish.disabled = false;
    btnPublish.innerHTML = originalBtnText;
  }

  if (typeof showToast === 'function') {
    showToast("🎉 Product published live! All students can now view and order it.");
  }
}

// Helper: Extract catalog items & price overrides from Google Sheet rows safely
function extractCatalogFromSheetRows(rows, sheetProducts, sheetPriceOverrides, sheetMrpOverrides) {
  if (!Array.isArray(rows)) return;
  rows.forEach(o => {
    if (!o || typeof o !== 'object') return;

    // 1. Price/MRP override row from Seller Panel
    const isPriceOverride = (String(o.orderId).includes('PRICE-OVERRIDE') || String(o.txnId).includes('PRICE_OVERRIDE'));
    if (isPriceOverride) {
      let pMeta = null;
      const metaFields = [o.notes, o.product];
      for (const mf of metaFields) {
        if (typeof mf === 'string' && mf.startsWith('{') && mf.endsWith('}')) {
          try {
            pMeta = JSON.parse(mf);
            if (pMeta && pMeta.name) break;
          } catch(e) {}
        }
      }
      const ovName = (pMeta && pMeta.name) || o.name;
      const ovPrice = (pMeta && pMeta.price) || parseFloat(o.amount || o.phone);
      const ovMrp = (pMeta && pMeta.mrp) || parseFloat(o.address);
      if (ovName && !isNaN(ovPrice) && ovPrice > 0) {
        sheetPriceOverrides[ovName] = ovPrice;
        if (!isNaN(ovMrp) && ovMrp > 0) sheetMrpOverrides[ovName] = ovMrp;
      }
      return;
    }

    // Ignore normal customer checkout orders (OD...) so test/cancelled orders never leak into catalog
    if (String(o.orderId || '').trim().toUpperCase().startsWith('OD')) return;

    // 2. Check if row represents a catalog product record
    const values = Object.values(o).map(v => typeof v === 'string' ? v.trim() : String(v || ''));
    const isCatalogItem = values.some(v =>
      v === 'CATALOG_PRODUCT' ||
      v.startsWith('PRD-') ||
      (v.startsWith('{') && (v.includes('"productId"') || v.includes('"photos"') || v.includes('"category"')))
    );
    if (!isCatalogItem) return;

    let parsedMeta = null;
    const candidateFields = [o.product, o.address, o.notes, o.name, o.txnId, o.phone, o.orderId];
    for (const field of candidateFields) {
      if (typeof field === 'string' && field.trim().startsWith('{') && field.trim().endsWith('}')) {
        try {
          const candidate = JSON.parse(field.trim());
          if (candidate && (candidate.name || candidate.title || candidate.id || candidate.productId)) {
            parsedMeta = candidate;
            break;
          }
        } catch (e) {}
      }
    }
    if (!parsedMeta) return;

    const prodId = (parsedMeta.productId || parsedMeta.id) || values.find(v => v.startsWith('PRD-')) || o.orderId || '';
    const prodName = parsedMeta.name || parsedMeta.title || 'Catalog Product';
    if (!prodId || !prodName) return;

    const prodPrice = Number(parsedMeta.price) || parseFloat(o.amount) || 0;
    const prodMrp = Number(parsedMeta.mrp) || Math.round(prodPrice * 1.35);
    const prodPhotos = Array.isArray(parsedMeta.photos) && parsedMeta.photos.length > 0
      ? parsedMeta.photos.filter(p => typeof p === 'string' && p.trim().length > 0)
      : (parsedMeta.image ? [parsedMeta.image] : ['images/logo-app.png']);

    const prodItem = {
      id: prodId,
      productId: prodId,
      name: prodName,
      title: prodName,
      category: parsedMeta.category || 'stationery',
      price: prodPrice,
      mrp: prodMrp < prodPrice ? prodPrice : prodMrp,
      paymentMode: parsedMeta.paymentMode === 'prepaid' ? 'prepaid' : (parsedMeta.paymentMode === 'cod' ? 'cod' : 'both'),
      badge: parsedMeta.badge || '✨ Fresh Stock',
      desc: parsedMeta.desc || parsedMeta.description || '',
      description: parsedMeta.desc || parsedMeta.description || '',
      photos: prodPhotos,
      image: prodPhotos[0] || 'images/logo-app.png',
      allImages: prodPhotos,
      classLevel: parsedMeta.classLevel || '',
      board: parsedMeta.board || '',
      subject: parsedMeta.subject || '',
      edition: parsedMeta.edition || '',
      contents: parsedMeta.contents || '',
      status: parsedMeta.status || 'Active',
      timestamp: parsedMeta.timestamp || o.timestamp || ''
    };

    const normName = normalizeCatalogIdentity(prodItem.name);
    if (isDeletedCatalogProduct(prodItem) || isGeneralAcademicPhysicalEducationProduct(prodItem)) return;
    if (!sheetProducts.some(sp => sp.id === prodItem.id || normalizeCatalogIdentity(sp.name) === normName)) {
      sheetProducts.push(prodItem);
    }
  });
}

// Sync products from Google Sheet for all visitors
async function syncCustomProductsWithSheet() {
  if (window._jkCatalogSyncPromise) return window._jkCatalogSyncPromise;
  const endpoint = typeof SCRIPT_URL !== 'undefined' ? SCRIPT_URL : 'https://script.google.com/macros/s/AKfycbw2onZMdMGJ2Z3Hzgr35yZUo-fl1UYNU5X-a9RS5EeXwKg86xBc0u6Tm3bk4fsOXd5rPA/exec';
  if (!endpoint) return;

  window._jkCatalogSyncPromise = (async () => {
   try {
    let sheetProducts = [];
    const sheetPriceOverrides = {};
    const sheetMrpOverrides = {};
    let parsedOrdersAlready = false;

    // 1. Fetch once from action=get_products (also handles unified orders fallback without a second 6MB request)
    try {
      const res = await fetchWithRetry(`${endpoint}?action=get_products&t=${Date.now()}`, {}, 1, 1200);
      if (res && res.ok) {
        const data = await res.json();
        if (data && data.status === 'success') {
          if (Array.isArray(data.products)) {
            data.products.forEach(p => {
              const prodPhotos = (Array.isArray(p.photos) && p.photos.length > 0)
                ? p.photos.filter(ph => typeof ph === 'string' && ph.trim().length > 0)
                : (p.image ? [p.image] : ['images/logo-app.png']);
              const prodItem = {
                id: p.productId || p.id,
                productId: p.productId || p.id,
                name: p.name || p.title,
                title: p.name || p.title,
                category: p.category || 'stationery',
                price: Number(p.price) || 0,
                mrp: Number(p.mrp) || Math.round((Number(p.price) || 0) * 1.35),
                paymentMode: p.paymentMode === 'prepaid' ? 'prepaid' : (p.paymentMode === 'cod' ? 'cod' : 'both'),
                badge: p.badge || '✨ Fresh Stock',
                desc: p.desc || p.description || '',
                description: p.desc || p.description || '',
                photos: prodPhotos,
                image: prodPhotos[0] || 'images/logo-app.png',
                allImages: prodPhotos,
                classLevel: p.classLevel || '',
                board: p.board || '',
                subject: p.subject || '',
                edition: p.edition || '',
                contents: p.contents || '',
                status: p.status || 'Active',
                timestamp: p.timestamp || ''
              };
              const normName = normalizeCatalogIdentity(prodItem.name);
              if (prodItem.id && !isDeletedCatalogProduct(prodItem) && !isGeneralAcademicPhysicalEducationProduct(prodItem) &&
                  !sheetProducts.some(sp => sp.id === prodItem.id || normalizeCatalogIdentity(sp.name) === normName)) {
                sheetProducts.push(prodItem);
              }
            });
          }
          if (Array.isArray(data.orders)) {
            extractCatalogFromSheetRows(data.orders, sheetProducts, sheetPriceOverrides, sheetMrpOverrides);
            parsedOrdersAlready = true;
          }
        }
      }
    } catch(e) {
      console.warn("get_products fetch error:", e);
    }

    // 2. Fallback to action=get_orders ONLY if get_products didn't already include orders
    if (!parsedOrdersAlready) {
      try {
        const ordersRes = await fetchWithRetry(`${endpoint}?action=get_orders&t=${Date.now()}`, {}, 1, 1200);
        if (ordersRes && ordersRes.ok) {
          const ordersData = await ordersRes.json();
          if (ordersData && ordersData.status === 'success' && Array.isArray(ordersData.orders)) {
            extractCatalogFromSheetRows(ordersData.orders, sheetProducts, sheetPriceOverrides, sheetMrpOverrides);
          }
        }
      } catch(e) {
        console.warn("get_orders catalog sync error:", e);
      }
    }

    if (Object.keys(sheetPriceOverrides).length > 0) {
      applyLivePriceAndMrpOverrides(sheetPriceOverrides, sheetMrpOverrides);
    }

    if (sheetProducts.length > 0) {
      const mergedMap = new Map();
      const nameToKey = new Map();

      CUSTOM_PRODUCTS.forEach(p => {
        if (!isDeletedCatalogProduct(p)) {
          const k = String(p.id || p.productId || p.name);
          mergedMap.set(k, p);
          nameToKey.set(normalizeCatalogIdentity(p.name || p.title), k);
        }
      });

      let hasGenuinelyNewProduct = false;

      sheetProducts.forEach(sp => {
        if (isGeneralAcademicPhysicalEducationProduct(sp) || isDeletedCatalogProduct(sp)) return;
        const spId = String(sp.id || sp.productId || '');
        const spNormName = normalizeCatalogIdentity(sp.name || sp.title);
        // Never duplicate or overwrite canonical verified local products
        if (CANONICAL_PRODUCT_IDS.has(spId) || (!spId && CANONICAL_PRODUCT_NAMES.has(spNormName))) return;

        const matchedKey = mergedMap.has(spId) ? spId : (!spId ? nameToKey.get(spNormName) : null);
        if (!matchedKey) {
          mergedMap.set(spId, sp);
          nameToKey.set(spNormName, spId);
          hasGenuinelyNewProduct = true;
        } else {
          const existing = mergedMap.get(matchedKey);
          const merged = mergeProductPreservingCanonical(existing, sp);
          if (merged && existing && (merged.image !== existing.image || merged.category !== existing.category || merged.paymentMode !== existing.paymentMode || merged.name !== existing.name)) {
            hasGenuinelyNewProduct = true;
          }
          mergedMap.set(matchedKey, merged);
        }
      });

      if (hasGenuinelyNewProduct) {
        CUSTOM_PRODUCTS = Array.from(mergedMap.values()).filter(p => !isDeletedCatalogProduct(p));
        persistCustomProductsCache(CUSTOM_PRODUCTS);

        registerAllCustomProducts(CUSTOM_PRODUCTS);
        renderDynamicStoreProducts();
        renderOwnerProductList();

        const q = document.getElementById('storeSearchInput') ? document.getElementById('storeSearchInput').value : '';
        if (typeof handleStoreLiveSearch === 'function') {
          handleStoreLiveSearch(q);
        }
      }
    }
   } catch (err) {
    console.warn("Could not sync products from sheet:", err);
   } finally {
    window._jkCatalogSyncPromise = null;
   }
  })();
  return window._jkCatalogSyncPromise;
}

// Real-time automatic synchronization with Firebase Firestore
function initRealtimeCatalogSync() {
  if (typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
    if (window._jkRealtimeCatalogSyncStarted) return;
    try {
      const db = firebase.firestore();

      // 1. Listen for new published catalog items
      db.collection('published_catalog').onSnapshot(snapshot => {
        const firestoreProducts = [];
        snapshot.forEach(doc => {
          const item = doc.data();
          if (item && (item.name || item.title)) {
            firestoreProducts.push(item);
          }
        });
        mergeAndRenderLiveProducts(firestoreProducts);
      }, err => {
        console.warn("Firestore real-time catalog listener notice:", err);
      });

      // 2. Listen for live price & MRP overrides from Seller Panel
      db.collection('price_overrides').onSnapshot(snapshot => {
        if (!snapshot || snapshot.empty) return;
        const priceMap = {};
        const mrpMap = {};
        snapshot.forEach(doc => {
          const item = doc.data();
          if (item && item.name) {
            const normName = normalizeCatalogIdentity(item.name);
            const updatedAt = Number(item.updatedAt || 0);
            // Never let historical stale price_overrides overwrite baked canonical product prices
            if (CANONICAL_PRODUCT_NAMES.has(normName) && updatedAt <= 1796320000000) {
              return;
            }
            if (item.price !== undefined && item.price !== null) {
              priceMap[item.name] = Number(item.price);
            }
            if (item.mrp !== undefined && item.mrp !== null) {
              mrpMap[item.name] = Number(item.mrp);
            }
          }
        });
        if (Object.keys(priceMap).length > 0) {
          window._jkFirestorePricesLoaded = true;
          applyLivePriceAndMrpOverrides(priceMap, mrpMap, true);
        }
      }, err => {
        console.warn("Firestore real-time price overrides notice:", err);
      });

      // 3. Listen for live stock & inventory overrides from Seller Hub
      db.collection('stock_overrides').onSnapshot(snapshot => {
        if (!snapshot || snapshot.empty) return;
        const stockMap = {};
        snapshot.forEach(doc => {
          const item = doc.data();
          if (item && item.name) {
            stockMap[item.name] = {
              status: item.status,
              qty: item.qty,
              updatedAt: item.updatedAt
            };
          }
        });
        if (Object.keys(stockMap).length > 0) {
          localStorage.setItem('jk_stock_overrides', JSON.stringify(stockMap));
          applyStockOverridesToStorefront();
        }
      }, err => {
        console.warn("Firestore real-time stock overrides notice:", err);
      });
      // 4. Listen for live Delivery & COD Rates from Seller Hub (Single Source of Truth)
      db.collection('settings').doc('delivery_rates').onSnapshot(doc => {
        if (doc && doc.exists) {
          const data = doc.data();
          if (data && data.rates && typeof data.rates === 'object') {
            try {
              localStorage.setItem('jk_district_rates', JSON.stringify(data.rates));
              if (typeof updateCheckoutOrderSummary === 'function' && document.getElementById('checkoutModal')?.classList.contains('active')) {
                updateCheckoutOrderSummary();
              }
            } catch (err) {}
          }
        }
      }, err => {
        console.warn("Firestore delivery_rates listener notice:", err);
      });
      window._jkRealtimeCatalogSyncStarted = true;
    } catch (e) {
      console.warn("Firestore real-time catalog setup error:", e);
    }
  }
}

function mergeAndRenderLiveProducts(incoming) {
  const mergedMap = new Map();
  const nameToKey = new Map();

  CUSTOM_PRODUCTS.filter(p => !isDeletedCatalogProduct(p)).forEach(p => {
    const k = String(p.id || p.productId || p.name);
    mergedMap.set(k, p);
    nameToKey.set(normalizeCatalogIdentity(p.name || p.title), k);
  });

  let hasGenuinelyNewProduct = false;

  (Array.isArray(incoming) ? incoming : []).forEach(sp => {
    if (!sp || isGeneralAcademicPhysicalEducationProduct(sp) || isDeletedCatalogProduct(sp)) return;
    const spId = String(sp.id || sp.productId || '').trim();
    const spNormName = normalizeCatalogIdentity(sp.name || sp.title);
    if (!spId && !spNormName) return;

    const key = spId || spNormName;
    const matchedKey = mergedMap.has(key) ? key : (!spId ? nameToKey.get(spNormName) : null);
    if (!matchedKey) {
      if (CANONICAL_PRODUCT_IDS.has(spId) || (!spId && CANONICAL_PRODUCT_NAMES.has(spNormName))) return;
      mergedMap.set(key, sp);
      nameToKey.set(spNormName, key);
      hasGenuinelyNewProduct = true;
    } else {
      const existing = mergedMap.get(matchedKey);
      const merged = mergeProductPreservingCanonical(existing, sp);
      if (merged !== existing && (
        merged.paymentMode !== existing.paymentMode ||
        merged.image !== existing.image ||
        merged.category !== existing.category ||
        merged.name !== existing.name ||
        merged.desc !== existing.desc ||
        merged.price !== existing.price ||
        merged.mrp !== existing.mrp ||
        merged.freeDelivery !== existing.freeDelivery ||
        merged.deliveryMode !== existing.deliveryMode
      )) {
        hasGenuinelyNewProduct = true;
      }
      mergedMap.set(matchedKey, merged);
    }
  });

  if (!hasGenuinelyNewProduct) return;

  CUSTOM_PRODUCTS = Array.from(mergedMap.values()).filter(p => !isDeletedCatalogProduct(p));
  persistCustomProductsCache(CUSTOM_PRODUCTS);
  registerAllCustomProducts(CUSTOM_PRODUCTS);
  renderDynamicStoreProducts();
  renderOwnerProductList();

  const q = document.getElementById('storeSearchInput') ? document.getElementById('storeSearchInput').value : '';
  if (typeof handleStoreLiveSearch === 'function') {
    handleStoreLiveSearch(q);
  }
}

// Render dynamic products on Storefront (School catalogs & dynamic stationery)
function renderDynamicStoreProducts() {
  renderSchoolCatalogSections();
  renderDynamicStationeryProducts();
}

function renderDynamicStationeryProducts() {
  const stationeryGrid = document.getElementById('academicStationeryGrid');
  if (!stationeryGrid) return;

  let dynamicWrap = document.getElementById('dynamicStationeryContainer');
  if (!dynamicWrap) {
    dynamicWrap = document.createElement('div');
    dynamicWrap.id = 'dynamicStationeryContainer';
    dynamicWrap.style.display = 'contents';
    stationeryGrid.insertBefore(dynamicWrap, stationeryGrid.firstChild || null);
  }

  const nonStationeryCats = new Set([
    'school-books', 'school', 'textbooks',
    'school-copies', 'copies', 'copy', 'registers',
    'exam-kits', 'exam-kit', 'master-kits', 'master-kit',
    'novels', 'novel',
    'coming-soon', 'comingsoon', 'pre-order',
    'resin'
  ]);

  const stationeryProducts = (Array.isArray(CUSTOM_PRODUCTS) ? CUSTOM_PRODUCTS : []).filter(p => {
    if (!p || isDeletedCatalogProduct(p) || isGeneralAcademicPhysicalEducationProduct(p)) return false;
    const cat = String(p.category || '').trim().toLowerCase();
    return !nonStationeryCats.has(cat);
  });

  if (stationeryProducts.length === 0) {
    if (dynamicWrap.childElementCount) dynamicWrap.replaceChildren();
    return;
  }

  // Skip rebuilding DOM if nothing in stationery products changed
  const batchSig = stationeryProducts.map((p, i) => {
    const pName = p.name || p.title || 'Product';
    const photos = Array.isArray(p.photos) && p.photos.length ? p.photos : [p.image || 'images/logo-app.png'];
    const imgSrc = photos[0] || 'images/logo-app.png';
    return `${p.id || pName}|${pName}|${getImageSignature(imgSrc)}|${getCustomPrice(pName, Number(p.price) || 0)}|${p.category || ''}|${i}`;
  }).join(';;');
  if (dynamicWrap.dataset.lastBatchSig === batchSig && dynamicWrap.childElementCount === stationeryProducts.length) {
    return;
  }
  dynamicWrap.dataset.lastBatchSig = batchSig;

  const html = stationeryProducts.map((p, index) => {
    const pName = p.name || p.title || 'Product';
    const safeInlineName = pName.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/[\r\n]/g, ' ');
    const photos = Array.isArray(p.photos) && p.photos.length ? p.photos : [p.image || 'images/logo-app.png'];
    const rawImageSource = photos[0] || 'images/logo-app.png';
    const imageSource = isPlaceholderProductImage(rawImageSource) ? 'images/logo-app.png' : rawImageSource;
    const image = safeEscape(imageSource);
    const price = getCustomPrice(pName, Number(p.price) || 0);
    const mrp = getCustomMrp(pName, Number(p.mrp) || Math.round(price * 1.35));
    const badge = p.badge || '✨ Fresh Stock';
    const cat = p.category || 'stationery';
    const productId = p.id || `${cat}:${pName}`;
    const productDescription = p.desc || p.description || '';
    const renderSignature = JSON.stringify([productId, pName, getImageSignature(imageSource), price, mrp, badge, cat, productDescription, index]);
    const loadingAttr = index < 6 ? 'eager' : 'lazy';
    const checkoutHandler = safeEscape(`openCheckout('${safeInlineName}', ${price}, 'physical', '${cat}')`);
    const cartHandler = safeEscape(`addToCart('${safeInlineName}', ${price}, 'physical', '${cat}')`);
    const waHandler = safeEscape(`orderViaWhatsApp('${safeInlineName}', ${price}, '${cat}')`);
    const detailsHandler = safeEscape(`openBookDetailsModal('${safeInlineName}')`);
    const favHandler = safeEscape(`toggleFavorite(this, '${safeInlineName}')`);

    return `
      <div class="product-card" data-product-id="${safeEscape(productId)}" data-render-signature="${safeEscape(renderSignature)}" data-category="${safeEscape(cat)}">
        <button class="wishlist-icon" onclick="${favHandler}" aria-label="Save ${safeEscape(pName)} to wishlist"><i class="fa-solid fa-heart"></i></button>
        <img src="${image}" alt="${safeEscape(pName)}" class="product-img" onerror="this.src='images/logo-app.png'" loading="${loadingAttr}" decoding="async" onclick="${detailsHandler}" style="cursor:pointer;">
        <div class="product-info">
          <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-bottom:8px;">
            <span class="product-badge" style="background:#fef3c7; color:#b45309; margin-bottom:0;"><i class="fa-solid fa-sparkles"></i> ${safeEscape(badge)}</span>
            ${(p.freeDelivery === true || p.deliveryMode === 'free' || p.deliveryCharge === 0) ? `<span style="background:#dcfce7; color:#15803d; border:1px solid #86efac; font-size:10.5px; font-weight:800; padding:3px 8px; border-radius:4px; display:inline-flex; align-items:center; gap:4px;"><i class="fa-solid fa-truck-fast"></i> Free Delivery</span>` : ''}
          </div>
          <h3 class="product-title" onclick="${detailsHandler}" style="cursor:pointer;">${safeEscape(pName)}</h3>
          <p class="product-desc">${safeEscape(productDescription)}</p>
          <div class="product-footer">
            <div style="display:flex; flex-direction:column;">
              <div style="display:flex; align-items:baseline; gap:6px;">
                <span class="product-price">₹${price}</span>
                ${mrp > price ? `<span style="text-decoration:line-through; color:#94a3b8; font-size:12.5px; font-weight:600;">₹${mrp}</span>` : ''}
              </div>
              ${mrp > price ? `<span style="color:#16a34a; font-size:11px; font-weight:800;">Save ₹${mrp - price} • Instant Dispatch</span>` : ''}
            </div>
            <div class="product-actions" style="gap:6px;">
              <button class="btn-icon" onclick="${cartHandler}" title="Add to Cart"><i class="fa-solid fa-cart-plus"></i></button>
              <button class="btn-icon" style="background:#22c55e; color:#fff; border-color:#16a34a;" onclick="${waHandler}" title="Order on WhatsApp"><i class="fa-brands fa-whatsapp"></i></button>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  const template = document.createElement('template');
  template.innerHTML = html;
  const existingById = new Map(
    Array.from(dynamicWrap.children, card => [card.dataset.productId, card])
  );

  Array.from(template.content.children).forEach((nextCard, index) => {
    let card = nextCard;
    const existing = existingById.get(card.dataset.productId);
    if (existing) {
      existingById.delete(card.dataset.productId);
      const exImgSrc = existing.querySelector('img')?.getAttribute('src') || '';
      const nextImgSrc = nextCard.querySelector('img')?.getAttribute('src') || '';
      const sigChanged = existing.dataset.renderSignature && nextCard.dataset.renderSignature && existing.dataset.renderSignature !== nextCard.dataset.renderSignature;
      const upgradedFromPlaceholder = isPlaceholderProductImage(exImgSrc) && !isPlaceholderProductImage(nextImgSrc);
      if (sigChanged || upgradedFromPlaceholder) {
        existing.replaceWith(nextCard);
        card = nextCard;
      } else {
        // Preserve pre-rendered static card intact to avoid DOM destruction & image flash
        card = existing;
      }
    }

    const currentAtIndex = dynamicWrap.children[index];
    if (currentAtIndex !== card) {
      dynamicWrap.insertBefore(card, currentAtIndex || null);
    }
  });

  existingById.forEach(card => card.remove());
}

function getSchoolCatalogClassLevel(value) {
  const match = String(value || '').match(/\d{1,2}/);
  if (!match) return '';
  const grade = Number(match[0]);
  return grade >= 1 && grade <= 12 ? String(grade) : '';
}

function matchesSchoolBooksClass(card, cls = activeSchoolBooksClass) {
  if (!card || !card.closest('#schoolBooksGrid') || cls === 'all') return true;
  const targetGrade = Number(String(cls).match(/\d{1,2}/)?.[0] || 0);
  const cardGrade = Number(getSchoolCatalogClassLevel(card.dataset.classLevel) || 0);
  if (targetGrade && cardGrade) return cardGrade === targetGrade;
  const text = card.textContent.toLowerCase();
  return text.includes('class ' + String(cls).toLowerCase()) ||
    text.includes(String(cls).toLowerCase() + ' board') ||
    text.includes(String(cls).toLowerCase() + ' stream');
}

function renderComingSoonCatalogProductCard(product) {
  const productName = String(product.name || product.title || 'Upcoming Product');
  const safeInlineName = productName
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/[\r\n]/g, ' ');
  const photos = Array.isArray(product.photos) && product.photos.length
    ? product.photos
    : [product.image || 'images/logo-app.png'];
  const image = safeEscape(photos[0] || 'images/logo-app.png');
  const rawPrice = Number(product.price) || 0;
  const price = getCustomPrice(productName, rawPrice);
  const rawMrp = Number(product.mrp) || Math.round(price * 1.35);
  const mrp = getCustomMrp(productName, rawMrp);
  const badge = product.badge || '⏳ Coming Soon';
  const waHandler = safeEscape(`preBookViaWhatsApp('${safeInlineName}')`);
  const favoriteHandler = safeEscape(`toggleFavorite(this, '${safeInlineName}')`);
  const detailsHandler = safeEscape(`openBookDetailsModal('${safeInlineName}')`);

  return `
    <div class="product-card" data-category="coming-soon">
      <button class="wishlist-icon" onclick="${favoriteHandler}" aria-label="Wishlist"><i class="fa-solid fa-heart"></i></button>
      <img src="${image}" alt="${safeEscape(productName)}" class="product-img" onerror="this.src='images/logo-app.png'" loading="eager" decoding="async" onclick="${detailsHandler}" style="cursor:pointer;">
      <div class="product-info">
        <span class="product-badge" style="background:#fef3c7; color:#92400e;"><i class="fa-solid fa-hourglass-half"></i> ${safeEscape(badge)}</span>
        <h3 class="product-title" style="cursor:pointer;" onclick="${detailsHandler}">${safeEscape(productName)}</h3>
        <p class="product-desc">${safeEscape(product.desc || product.description || '')}</p>
        <div class="product-footer">
          <div style="display:flex; flex-direction:column;">
            <div style="display:flex; align-items:baseline; gap:6px;">
              <span class="product-price" style="color:#64748b; font-size:14px;">${price > 0 ? `₹${price}` : 'Launching Soon'}</span>
              ${mrp > price && price > 0 ? `<span style="text-decoration:line-through; color:#94a3b8; font-size:12px; font-weight:600;">₹${mrp}</span>` : ''}
            </div>
            <span style="color:#16a34a; font-size:11px; font-weight:800;"><i class="fa-solid fa-check"></i> Less Than MRP &amp; Book Sellers Price</span>
          </div>
          <div class="product-actions" style="gap:6px;">
            <button class="buy-btn" style="flex:1; background:#f59e0b; color:#78350f; font-weight:700; border:none; padding:8px 12px; border-radius:6px; cursor:pointer;" onclick="${waHandler}">
              <i class="fa-brands fa-whatsapp"></i> Pre-Book
            </button>
            ${price > 0 ? `<button class="buy-btn" style="background:#2563eb; color:#fff; border:none; padding:8px 12px; border-radius:6px; cursor:pointer;" onclick="openCheckout('${safeInlineName}', ${price}, 'physical', 'coming-soon')"><i class="fa-solid fa-bolt"></i> Order</button>` : ''}
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderSchoolCatalogProductCard(product, sectionType) {
  const productName = String(product.name || product.title || 'Product');
  const category = sectionType === 'books' ? 'school-books' : 'school-copies';
  const safeInlineName = productName
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/[\r\n]/g, ' ');
  const grade = getSchoolCatalogClassLevel(product.classLevel);
  const gradeLabel = grade ? `Class ${grade}${grade === '1' ? 'st' : grade === '2' ? 'nd' : grade === '3' ? 'rd' : 'th'}` : '';
  const photos = Array.isArray(product.photos) && product.photos.length
    ? product.photos
    : [product.image || 'images/logo-app.png'];
  const image = safeEscape(photos[0] || 'images/logo-app.png');
  const price = getCustomPrice(productName, Number(product.price) || 0);
  const mrp = getCustomMrp(productName, Number(product.mrp) || Math.round(price * 1.35));
  const stock = getProductStock(productName);
  const outOfStock = stock.status === 'out_of_stock' || Number(stock.qty) <= 0;
  const stockLabel = outOfStock ? 'Out of stock' : 'In stock';
  const classMeta = gradeLabel ? ` · ${gradeLabel}` : '';
  const productId = product.id || product.productId || productName;
  const checkoutHandler = safeEscape(`openCheckout('${safeInlineName}', ${price}, 'physical', '${category}')`);
  const cartHandler = safeEscape(`addToCart('${safeInlineName}', ${price}, 'physical', '${category}')`);
  const detailsHandler = safeEscape(`openBookDetailsModal('${safeInlineName}')`);
  const favoriteHandler = safeEscape(`toggleFavorite(this, '${safeInlineName}')`);

  return `
    <div class="product-card school-catalog-product-card" data-product-id="${safeEscape(productId)}" data-category="${category}" data-class-level="${grade}" data-stock-status="${outOfStock ? 'out_of_stock' : 'in_stock'}">
      <button class="wishlist-icon" onclick="${favoriteHandler}" aria-label="Add ${safeEscape(productName)} to wishlist"><i class="fa-solid fa-heart"></i></button>
      <img src="${image}" alt="${safeEscape(productName)}" class="product-img" onerror="this.src='images/logo-app.png'" loading="eager" decoding="async" onclick="${detailsHandler}" style="cursor:pointer;">
      <div class="product-info">
        <div style="font-size:11px; color:#2563eb; font-weight:700; margin-bottom:4px; text-transform:uppercase; letter-spacing:.4px;">
          ${sectionType === 'books' ? 'School Books' : 'School Copies'}${classMeta ? safeEscape(classMeta) : ''}
        </div>
        <h3 class="product-title" style="cursor:pointer;" onclick="${detailsHandler}">${safeEscape(productName)}</h3>
        <p class="product-desc">${safeEscape(product.desc || product.description || '')}</p>
        <div style="font-size:11px; color:${outOfStock ? '#b91c1c' : '#166534'}; font-weight:700; margin-bottom:6px;">${stockLabel}</div>
        <div class="product-footer">
          <div style="display:flex; flex-direction:column;">
            <div style="display:flex; align-items:baseline; gap:6px;">
              <span class="product-price">₹${price}</span>
              ${mrp > price ? `<span style="text-decoration:line-through; color:#94a3b8; font-size:13px; font-weight:600;">₹${mrp}</span>` : ''}
            </div>
          </div>
          <div class="product-actions" style="gap:6px;">
            <button type="button" class="btn-icon" onclick="${cartHandler}" title="Add to Cart" ${outOfStock ? 'disabled' : ''}><i class="fa-solid fa-cart-plus"></i></button>
            <button type="button" class="btn-icon" onclick="${detailsHandler}" title="${photos.length} product photo${photos.length === 1 ? '' : 's'}"><i class="fa-solid fa-eye"></i></button>
          </div>
        </div>
      </div>
    </div>
  `;
}

// Reconcile grid items without destroying existing DOM nodes (zero flicker & zero duplicate reload)
function reconcileGridPreservingExisting(container, items, renderHtmlFn) {
  if (!container) return;
  if (!Array.isArray(items) || items.length === 0) {
    if (container.childElementCount) container.replaceChildren();
    return;
  }
  const existingById = new Map();
  const existingByTitle = new Map();
  Array.from(container.children).forEach(card => {
    if (card.dataset && card.dataset.productId) existingById.set(card.dataset.productId, card);
    const tEl = card.querySelector('.product-title');
    if (tEl) existingByTitle.set(normalizeCatalogIdentity(tEl.textContent), card);
  });

  const html = items.map(renderHtmlFn).join('');
  const tpl = document.createElement('template');
  tpl.innerHTML = html;

  Array.from(tpl.content.children).forEach((nextCard, index) => {
    const pid = nextCard.dataset && nextCard.dataset.productId;
    const tEl = nextCard.querySelector('.product-title');
    const normTitle = tEl ? normalizeCatalogIdentity(tEl.textContent) : '';
    const existing = (pid && existingById.get(pid)) || (normTitle && existingByTitle.get(normTitle));

    let cardToPlace = nextCard;
    if (existing) {
      if (pid) existingById.delete(pid);
      if (normTitle) existingByTitle.delete(normTitle);
      const exImgSrc = existing.querySelector('img')?.getAttribute('src') || '';
      const nextImgSrc = nextCard.querySelector('img')?.getAttribute('src') || '';
      const upgradedFromPlaceholder = isPlaceholderProductImage(exImgSrc) && !isPlaceholderProductImage(nextImgSrc);
      if (upgradedFromPlaceholder) {
        existing.replaceWith(nextCard);
        cardToPlace = nextCard;
      } else {
        cardToPlace = existing;
      }
    }

    const currentAtIndex = container.children[index];
    if (currentAtIndex !== cardToPlace) {
      container.insertBefore(cardToPlace, currentAtIndex || null);
    }
  });
}

function renderSchoolCatalogSections() {
  const copiesHeader = document.getElementById('school-copies-header');
  const copiesGrid = document.getElementById('copiesGrid');
  const booksHeader = document.getElementById('school-books-header');
  const booksGrid = document.getElementById('schoolBooksGrid');
  const classMenu = document.getElementById('schoolClassMenu');
  const copiesCategoryCard = document.getElementById('school-copies-category-card');
  const booksCategoryCard = document.getElementById('school-books-category-card');
  if (!copiesHeader || !copiesGrid || !booksHeader || !booksGrid || !classMenu) return;

  const products = (Array.isArray(CUSTOM_PRODUCTS) ? CUSTOM_PRODUCTS : [])
    .filter(product => product && !isDeletedCatalogProduct(product));
  const copyCategories = new Set(['school-copies', 'copies', 'copy', 'registers']);
  const bookCategories = new Set(['school-books', 'school', 'textbooks']);
  const examKitCategories = new Set(['exam-kits', 'exam-kit', 'master-kits', 'master-kit']);
  const copies = products.filter(product => copyCategories.has(String(product.category || '').trim().toLowerCase()));
  const books = products.filter(product => bookCategories.has(String(product.category || '').trim().toLowerCase()));
  const uploadedKits = products.filter(product => examKitCategories.has(String(product.category || '').trim().toLowerCase()));

  // Reconcile dynamic Exam Master Kits cleanly without wiping static HTML nodes
  const examKitsGrid = document.getElementById('examKitsGrid');
  if (examKitsGrid) {
    let dynamicContainer = document.getElementById('dynamicExamKitsContainer');
    if (!dynamicContainer) {
      dynamicContainer = document.createElement('div');
      dynamicContainer.id = 'dynamicExamKitsContainer';
      dynamicContainer.style.display = 'contents';
      examKitsGrid.appendChild(dynamicContainer);
    }
    reconcileGridPreservingExisting(dynamicContainer, uploadedKits, product => {
      const pName = String(product.name || product.title || 'Master Kit');
      const safeInlineName = pName.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/[\r\n]/g, ' ');
      const photos = Array.isArray(product.photos) && product.photos.length ? product.photos : [product.image || 'images/logo-app.png'];
      const image = safeEscape(photos[0] || 'images/logo-app.png');
      const price = getCustomPrice(pName, Number(product.price) || 0);
      const mrp = getCustomMrp(pName, Number(product.mrp) || Math.round(price * 1.35));
      const grade = getSchoolCatalogClassLevel(product.classLevel);
      const gradeLabel = grade ? `CLASS ${grade}TH JKBOSE` : 'JKBOSE BOARD PREP';
      const badge = product.badge || '2026 BOARD SPECIAL • TOPPER PACK';
      const productId = product.id || product.productId || pName;
      const checkoutHandler = safeEscape(`openCheckout('${safeInlineName}', ${price}, 'physical', 'notes')`);
      const cartHandler = safeEscape(`addToCart('${safeInlineName}', ${price}, 'physical', 'notes')`);
      const waHandler = safeEscape(`orderViaWhatsApp('${safeInlineName}', ${price}, 'notes')`);
      const favHandler = safeEscape(`toggleFavorite(this, '${safeInlineName}')`);

      return `
        <div class="product-card" data-product-id="${safeEscape(productId)}" style="border: 2px solid #ea580c; background: #fffdfa; box-shadow: 0 8px 24px rgba(234, 88, 12, 0.08);" data-category="exam-kits">
          <button class="wishlist-icon" onclick="${favHandler}"><i class="fa-solid fa-heart"></i></button>
          <div style="position:relative;">
            <img src="${image}" alt="${safeEscape(pName)}" class="product-img" onerror="this.src='images/logo-app.png'" loading="eager" decoding="async">
            <span class="product-badge" style="position:absolute; top:12px; left:12px; background:linear-gradient(135deg, #ea580c, #c2410c); color:#fff; font-weight:800; box-shadow:0 4px 10px rgba(234,88,12,0.35);">
              <i class="fa-solid fa-fire"></i> ${safeEscape(badge)}
            </span>
          </div>
          <div class="product-info">
            <div style="display:flex; align-items:center; gap:6px; margin-bottom:4px;">
              <span style="background:#ffedd5; color:#9a3412; font-size:11px; font-weight:800; padding:2px 8px; border-radius:4px;">${safeEscape(gradeLabel)}</span>
              <span style="color:#f59e0b; font-weight:800; font-size:12px;"><i class="fa-solid fa-star"></i> Master Kit Collection</span>
            </div>
            <h3 class="product-title" style="font-size:17px; font-weight:800; color:#0f172a;">${safeEscape(pName)}</h3>
            <p class="product-desc" style="color:#475569; font-size:12.5px; line-height:1.5;">${safeEscape(product.desc || product.description || '')}</p>
            <div class="product-footer" style="margin-top:10px;">
              <div style="display:flex; flex-direction:column;">
                <div style="display:flex; align-items:baseline; gap:6px;">
                  <span class="product-price" style="font-size:22px; color:#ea580c;">₹${price}</span>
                  ${mrp > price ? `<span style="text-decoration:line-through; color:#94a3b8; font-size:13px; font-weight:600;">₹${mrp}</span>` : ''}
                </div>
                ${mrp > price ? `<span style="color:#16a34a; font-size:11px; font-weight:800;">Save ₹${mrp - price} • Free Pattan Delivery</span>` : ''}
              </div>
              <div class="product-actions" style="gap:6px;">
                <button class="buy-btn" style="flex:1; background:#ea580c; border:none; padding:9px 12px;" onclick="${checkoutHandler}">
                  <i class="fa-solid fa-bolt"></i> Buy Now
                </button>
                <button class="btn-icon" onclick="${cartHandler}" title="Add to Cart">
                  <i class="fa-solid fa-cart-plus"></i>
                </button>
                <button class="btn-icon" style="background:#22c55e; color:#fff; border-color:#16a34a;" onclick="${waHandler}" title="Order on WhatsApp">
                  <i class="fa-brands fa-whatsapp"></i>
                </button>
              </div>
            </div>
          </div>
        </div>
      `;
    });
  }

  copiesHeader.style.display = copies.length ? 'flex' : 'none';
  copiesGrid.style.display = copies.length ? '' : 'none';
  if (copiesCategoryCard) copiesCategoryCard.style.display = copies.length ? '' : 'none';
  reconcileGridPreservingExisting(copiesGrid, copies, product => renderSchoolCatalogProductCard(product, 'copies'));

  booksHeader.style.display = books.length ? 'flex' : 'none';
  booksGrid.style.display = books.length ? '' : 'none';
  if (booksCategoryCard) booksCategoryCard.style.display = books.length ? '' : 'none';
  reconcileGridPreservingExisting(booksGrid, books, product => renderSchoolCatalogProductCard(product, 'books'));

  const hasClassProducts = books.some(product => getSchoolCatalogClassLevel(product.classLevel));
  classMenu.style.display = hasClassProducts ? 'flex' : 'none';
  if (!hasClassProducts) activeSchoolBooksClass = 'all';
  const activeTab = Array.from(classMenu.querySelectorAll('.school-class-tab'))
    .find(tab => tab.dataset.class === activeSchoolBooksClass) || classMenu.querySelector('[data-class="all"]');
  if (activeTab) filterSchoolClassBooks(activeSchoolBooksClass, activeTab);

  // Render uploaded novels into the Novels Modal collection
  renderDynamicNovelsInModal(products);

  // Render dynamic Coming Soon / Pre-Orders section
  const comingSoonCategories = new Set(['coming-soon', 'comingsoon', 'pre-order', 'preorder', 'upcoming']);
  const comingSoonProducts = products.filter(product => comingSoonCategories.has(String(product.category || '').trim().toLowerCase()));
  const comingSoonHeader = document.getElementById('section-coming-soon-header');
  const comingSoonGrid = document.getElementById('comingSoonGrid');
  if (comingSoonGrid) {
    if (comingSoonProducts.length > 0) {
      if (comingSoonHeader) comingSoonHeader.style.display = 'flex';
      comingSoonGrid.style.display = '';
      comingSoonGrid.innerHTML = comingSoonProducts.map(p => renderComingSoonCatalogProductCard(p)).join('');
    } else {
      if (comingSoonHeader) comingSoonHeader.style.display = 'none';
      comingSoonGrid.style.display = 'none';
      comingSoonGrid.innerHTML = '';
    }
  }

  if (typeof initCardSwipes === 'function') initCardSwipes();
}

// Open & Close Novels Dedicated Modal Window
function openNovelsModal() {
  const modal = document.getElementById('novelsCollectionModal');
  if (modal) {
    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';
    if (typeof initCardSwipes === 'function') initCardSwipes();
  }
}

function closeNovelsModal() {
  const modal = document.getElementById('novelsCollectionModal');
  if (modal) {
    modal.style.display = 'none';
    document.body.style.overflow = '';
  }
}

function renderDynamicNovelsInModal(products) {
  const container = document.getElementById('dynamicUploadedNovelsContainer');
  if (!container) return;

  const novelCategories = new Set(['novels', 'novel', 'bestseller', 'bestsellers']);
  const uploadedNovels = (Array.isArray(products) ? products : []).filter(p => {
    const cat = String(p.category || '').trim().toLowerCase();
    return novelCategories.has(cat);
  });

  // Update total badge count
  const badgeCountEl = document.getElementById('novelsTotalBadgeCount');
  const countTextEl = document.getElementById('novelsModalCountText');
  const totalCount = 10 + uploadedNovels.length;
  if (badgeCountEl) badgeCountEl.textContent = `${totalCount} Books`;
  if (countTextEl) countTextEl.textContent = `${totalCount} Bestsellers & Novels`;

  if (uploadedNovels.length === 0) {
    container.innerHTML = '';
    return;
  }

  const cardsHtml = uploadedNovels.map((prod, idx) => {
    const photos = (prod.photos && prod.photos.length > 0) ? prod.photos : [prod.image || 'images/logo-app.png'];
    const pName = prod.name || prod.title || 'Novel';
    const safeName = pName.replace(/'/g, "\\'");
    const rawPrice = Number(prod.price) || 0;
    const price = getCustomPrice(pName, rawPrice);
    const rawMrp = Number(prod.mrp) || Math.round(price * 1.35);
    const mrp = getCustomMrp(pName, rawMrp);
    const discount = mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0;
    const badgeText = prod.badge || '✨ Bestseller';
    const safeCarouselId = `carousel-upnovel-${idx}`;

    let trackHtml = '';
    photos.forEach((ph, pIdx) => {
      trackHtml += `<img src="${ph}" alt="${safeEscape(pName)} - Photo ${pIdx + 1}" class="carousel-img ${pIdx === 0 ? 'active' : ''}" loading="lazy" decoding="async" onclick="openBookDetailsModal('${safeName}')">`;
    });

    let dotsHtml = '';
    if (photos.length > 1) {
      photos.forEach((_, pIdx) => {
        dotsHtml += `<span class="carousel-dot ${pIdx === 0 ? 'active' : ''}" onclick="setCardPhoto('${safeCarouselId}', ${pIdx}, event)"></span>`;
      });
    }

    const isAmbassadorItem = Boolean(prod.isAmbassadorProduct || (prod.ambassadorEmail && prod.ambassadorEmail.length > 0) || (prod.uploader && prod.uploader.startsWith('ambassador:')));
    const ambassadorRibbon = isAmbassadorItem ? `
      <span class="ambassador-curated-ribbon" title="Curated Pick" style="position:absolute; top:10px; left:10px; z-index:10; background:linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%); color:#ffffff; font-size:10.5px; font-weight:800; padding:3px 9px; border-radius:20px; box-shadow:0 3px 8px rgba(37,99,235,0.35); display:inline-flex; align-items:center; gap:5px; border:1px solid rgba(255,255,255,0.3);">
        <i class="fa-solid fa-ribbon" style="color:#fbbf24;"></i> Verified Choice
      </span>
    ` : '';

    return `
      <div class="book-product-card" data-category="novels" data-stock-status="in_stock">
        <button class="wishlist-icon" onclick="toggleFavorite(this, '${safeName}')"><i class="fa-solid fa-heart"></i></button>
        ${ambassadorRibbon}
        <span class="product-badge" style="background:#fef3c7; color:#b45309; z-index:9; ${isAmbassadorItem ? 'top:38px;' : ''}"><i class="fa-solid fa-sparkles"></i> ${safeEscape(badgeText)}</span>
        ${(p.freeDelivery === true || p.deliveryMode === 'free' || p.deliveryCharge === 0) ? `<span style="position:absolute; top:${isAmbassadorItem ? '68px' : '38px'}; left:10px; z-index:9; background:#dcfce7; color:#15803d; border:1px solid #86efac; font-size:10.5px; font-weight:800; padding:3px 8px; border-radius:4px; display:inline-flex; align-items:center; gap:4px;"><i class="fa-solid fa-truck-fast"></i> Free Delivery</span>` : ''}

        <div class="swipe-photo-container" id="${safeCarouselId}">
          ${photos.length > 1 ? `
            <div class="carousel-arrow prev" onclick="cycleCardPhoto('${safeCarouselId}', -1, event)"><i class="fa-solid fa-chevron-left"></i></div>
            <div class="carousel-arrow next" onclick="cycleCardPhoto('${safeCarouselId}', 1, event)"><i class="fa-solid fa-chevron-right"></i></div>
          ` : ''}
          <div class="carousel-track">
            ${trackHtml}
          </div>
          ${photos.length > 1 ? `<div class="carousel-dots">${dotsHtml}</div>` : ''}
          <div class="card-dim-tag" onclick="openBookDetailsModal('${safeName}')" title="Tap to inspect product">
            <i class="fa-solid fa-images"></i> ${photos.length} Photo${photos.length > 1 ? 's' : ''}
          </div>
        </div>

        <div class="product-info">
          <div style="font-size:12px; color:#2563eb; font-weight:700; margin-bottom:2px; text-transform:uppercase; letter-spacing:0.5px;">
            NOVELS &amp; BESTSELLERS
          </div>
          <h3 class="product-title" style="cursor:pointer;" onclick="openBookDetailsModal('${safeName}')">${safeEscape(pName)}</h3>
          <div style="display:flex; align-items:center; gap:6px; margin-bottom:6px; font-size:12px;">
            <span class="student-trust-badge">Student Edition</span>
            <span style="margin-left:auto; background:#dcfce7; color:#166534; padding:2px 8px; border-radius:4px; font-weight:700; font-size:11px;">In stock</span>
          </div>
          <div class="delivery-estimate-badge"><i class="fa-solid fa-truck-fast"></i> Check delivery options and charges at checkout</div>
          <div style="display:flex; gap:6px; margin: 6px 0 10px; flex-wrap:wrap;">
            <button type="button" class="btn-look-inside" onclick="openSamplePreviewModal('${safeName}')"><i class="fa-solid fa-book-open-reader"></i> Look Inside</button>
            <button type="button" class="btn-whatsapp-direct" style="padding:4px 9px; font-size:11.5px;" onclick="orderBookViaWhatsApp('${safeName}', ${price})"><i class="fa-brands fa-whatsapp"></i> WhatsApp</button>
          </div>
          <p class="product-desc">${safeEscape(prod.desc || prod.description || 'Authentic paperback student edition.')}</p>
          <div class="product-footer">
            <div style="display:flex; flex-direction:column;">
              <div style="display:flex; align-items:baseline; gap:6px;">
                <span class="product-price">₹${price}</span>
                ${mrp > price ? `<span style="text-decoration:line-through; color:#94a3b8; font-size:13px; font-weight:600;">₹${mrp}</span>` : ''}
              </div>
              ${discount > 0 ? `<span style="color:#10b981; font-size:11.5px; font-weight:800;">Save ${discount}% Today</span>` : ''}
            </div>
            <div class="product-actions" style="gap:6px;">
              <button class="btn-icon" onclick="addToCart('${safeName}', ${price}, 'physical', 'novels')" title="Add to Cart"><i class="fa-solid fa-cart-plus"></i></button>
              <button class="btn-icon" onclick="openBookDetailsModal('${safeName}')" title="Inspect Photos & Details" style="background:#f1f5f9; color:#475569;"><i class="fa-solid fa-eye"></i></button>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = cardsHtml;
}

// Render Owner Product List in account.html
function renderOwnerProductList() {
  const container = document.getElementById('ownerProductsListContainer');
  if (!container) return;

  if (!CUSTOM_PRODUCTS || CUSTOM_PRODUCTS.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; padding: 40px 20px; background: #f8fafc; border: 1.5px dashed #cbd5e1; border-radius: 14px;">
        <span style="font-size: 36px; display: block; margin-bottom: 8px;">📦</span>
        <h4 style="font-size: 16px; font-weight: 700; color: #1e293b; margin: 0 0 6px;">No custom products added yet</h4>
        <p style="font-size: 13px; color: #64748b; margin: 0;">Use the form above to upload your first book, notes, or stationery product.</p>
      </div>
    `;
    return;
  }

  let html = `
    <div style="display: flex; flex-direction: column; gap: 14px;">
  `;

  CUSTOM_PRODUCTS.forEach((prod) => {
    const photos = (prod.photos && prod.photos.length > 0) ? prod.photos : [prod.image || 'images/logo-app.png'];
    const safeId = (prod.id || prod.productId || '').replace(/'/g, "\\'");
    const price = Number(prod.price) || 0;
    const mrp = Number(prod.mrp) || Math.round(price * 1.35);

    html += `
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 14px 18px; background: white; border: 1px solid #e2e8f0; border-radius: 12px; gap: 14px; flex-wrap: wrap;">
        <div style="display: flex; align-items: center; gap: 14px; min-width: 240px; flex: 1;">
          <img src="${photos[0]}" alt="${prod.name}" style="width: 58px; height: 68px; object-fit: cover; border-radius: 8px; border: 1px solid #e2e8f0;">
          <div>
            <h4 style="font-size: 15px; font-weight: 800; color: #0f172a; margin: 0 0 4px;">${prod.name || prod.title}</h4>
            <div style="display: flex; align-items: center; gap: 8px; font-size: 12.5px; color: #64748b; flex-wrap: wrap;">
              <span style="background: #eff6ff; color: #2563eb; padding: 2px 8px; border-radius: 4px; font-weight: 700; font-size: 11px;">${(prod.category || 'books').toUpperCase()}</span>
              <span><strong>₹${price}</strong> (MRP: ₹${mrp})</span>
              <span><i class="fa-solid fa-camera"></i> ${photos.length} photo${photos.length > 1 ? 's' : ''}</span>
            </div>
          </div>
        </div>

        <div style="display: flex; align-items: center; gap: 10px;">
          <a href="store.html" target="_blank" style="padding: 7px 12px; font-size: 12.5px; font-weight: 700; color: #2563eb; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; text-decoration: none; display: inline-flex; align-items: center; gap: 6px;">
            <i class="fa-solid fa-arrow-up-right-from-square"></i> View in Store
          </a>
          <button type="button" onclick="deleteProductByOwner('${safeId}')" style="padding: 7px 12px; font-size: 12.5px; font-weight: 700; color: #dc2626; background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;">
            <i class="fa-solid fa-trash-can"></i> Remove
          </button>
        </div>
      </div>
    `;
  });

  html += `</div>`;
  container.innerHTML = html;
}

// Delete Product by Owner
async function deleteProductByOwner(prodId) {
  const user = (typeof getCurrentUser === 'function') ? getCurrentUser() : null;
  const isOwner = (typeof isStrictStoreOwner === 'function') && isStrictStoreOwner(user);
  if (!isOwner) {
    if (typeof showToast === 'function') showToast("⛔ Access restricted.");
    return;
  }

  if (!confirm("Are you sure you want to remove this product from the live catalog? Students will no longer see it.")) {
    return;
  }

  const product = CUSTOM_PRODUCTS.find(item =>
    String(item.id || item.productId || '') === String(prodId)
  ) || { id: prodId };
  const productName = product.name || product.title || '';
  rememberDeletedCatalogProduct({ ...product, id: prodId });
  CUSTOM_PRODUCTS = CUSTOM_PRODUCTS.filter(item => !isDeletedCatalogProduct(item));
  purgeDeletedCatalogCache();
  try {
    localStorage.setItem('jk_custom_products', JSON.stringify(CUSTOM_PRODUCTS));
  } catch (error) {
    console.warn('Could not update the local catalog cache:', error);
  }

  renderDynamicStoreProducts();
  renderOwnerProductList();

  let firestoreDeleteFailed = false;
  if (typeof firebase !== 'undefined' && firebase.firestore && firebase.apps && firebase.apps.length) {
    try {
      const db = firebase.firestore();
      const documentIds = new Set([
        String(prodId || ''),
        String(product.id || ''),
        String(product.productId || ''),
        String(productName || '').toLowerCase().replace(/[^a-z0-9_-]/g, '_').substring(0, 80)
      ].filter(Boolean));
      const references = Array.from(documentIds, id => db.collection('published_catalog').doc(id));
      await Promise.all(references.map(ref => ref.delete()));
      if (productName) {
        try {
          const [nameMatches, titleMatches] = await Promise.all([
            db.collection('published_catalog').where('name', '==', productName).get(),
            db.collection('published_catalog').where('title', '==', productName).get()
          ]);
          const duplicateReferences = new Map(
            [...nameMatches.docs, ...titleMatches.docs].map(doc => [doc.ref.path, doc.ref])
          );
          await Promise.all(Array.from(duplicateReferences.values(), ref => ref.delete()));
        } catch (error) {
          firestoreDeleteFailed = true;
          console.error('Could not search for duplicate published catalog products:', error);
        }
      }
    } catch (error) {
      firestoreDeleteFailed = true;
      console.error('Could not remove the published Firestore product:', error);
    }
  } else {
    firestoreDeleteFailed = true;
    console.warn('Firebase is unavailable; the catalog removal could not be applied to Firestore.');
  }

  let sheetDeleteSent = false;
  try {
    const postData = new URLSearchParams();
    postData.append('action', 'delete_product');
    postData.append('product_id', prodId);
    postData.append('product_name', productName);

    const endpoint = typeof SCRIPT_URL !== 'undefined' ? SCRIPT_URL : 'https://script.google.com/macros/s/AKfycbw2onZMdMGJ2Z3Hzgr35yZUo-fl1UYNU5X-a9RS5EeXwKg86xBc0u6Tm3bk4fsOXd5rPA/exec';
    await fetch(endpoint, {
      method: 'POST',
      body: postData,
      mode: 'no-cors'
    });
    sheetDeleteSent = true;
  } catch (error) {
    console.error('Could not dispatch the catalog deletion to Google Sheets:', error);
  }

  if (typeof showToast === 'function') {
    const remoteWarning = firestoreDeleteFailed || !sheetDeleteSent
      ? ' It was hidden on this device, but a cloud source may need a retry.'
      : '';
    showToast(`🗑️ Product removed from the store catalog.${remoteWarning}`);
  }
}

// --- ZAPVI-STYLE UI CONTROLLERS ---
let currentZapviSlideIndex = 0;
let zapviCarouselTimer = null;

function setZapviSlide(index) {
  const slides = document.querySelectorAll('.zapvi-hero-slide');
  const dots = document.querySelectorAll('.zapvi-carousel-dot');
  if (slides.length === 0) return;

  currentZapviSlideIndex = (index + slides.length) % slides.length;

  slides.forEach((slide, i) => {
    slide.classList.toggle('active', i === currentZapviSlideIndex);
  });

  dots.forEach((dot, i) => {
    dot.classList.toggle('active', i === currentZapviSlideIndex);
  });
}

function nextZapviSlide() {
  setZapviSlide(currentZapviSlideIndex + 1);
  resetZapviSlideTimer();
}

function prevZapviSlide() {
  setZapviSlide(currentZapviSlideIndex - 1);
  resetZapviSlideTimer();
}

function resetZapviSlideTimer() {
  if (zapviCarouselTimer) clearInterval(zapviCarouselTimer);
  zapviCarouselTimer = setInterval(() => {
    setZapviSlide(currentZapviSlideIndex + 1);
  }, 5500);
}

// Start Zapvi carousel auto-play on load
if (typeof window !== 'undefined') {
  window.addEventListener('load', () => {
    resetZapviSlideTimer();
  });
}

function toggleZapviDropdown(e) {
  if (e) e.stopPropagation();
  const dropdown = document.getElementById('zapviMoreDropdown');
  if (dropdown) dropdown.classList.toggle('open');
}

function closeZapviDropdown() {
  const dropdown = document.getElementById('zapviMoreDropdown');
  if (dropdown) dropdown.classList.remove('open');
}

// Dismiss Zapvi dropdown on click outside
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const dropdown = document.getElementById('zapviMoreDropdown');
    if (dropdown && !dropdown.contains(e.target)) {
      dropdown.classList.remove('open');
    }
  });
}

function openZapviOffersModal(e) {
  if (e) e.preventDefault();
  const offersEl = document.getElementById('topOffersShowcase') || document.getElementById('offers');
  if (offersEl) {
    offersEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    offersEl.style.transition = 'transform 0.3s ease';
    offersEl.style.transform = 'scale(1.02)';
    setTimeout(() => { offersEl.style.transform = 'scale(1)'; }, 400);
  }
}

function focusStoreSearch() {
  const searchInput = document.getElementById('storeSearchInput');
  if (searchInput) {
    searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
    searchInput.focus();
  }
}

// Open and filter to specific category section smoothly
function openStoreCategorySection(catName, specificQuery) {
  closeZapviDropdown();
  
  if (typeof setStoreCategoryFilter === 'function') {
    setStoreCategoryFilter(catName);
  }
  
  const searchInput = document.getElementById('storeSearchInput');
  if (specificQuery && searchInput) {
    searchInput.value = specificQuery;
    handleStoreLiveSearch(specificQuery);
  } else if (!specificQuery && searchInput && searchInput.value) {
    searchInput.value = '';
    handleStoreLiveSearch('');
  }

  // Scroll smoothly to target section or store search container
  setTimeout(() => {
    let target = null;
    if (catName === 'exam-kits') {
      target = document.getElementById('section-exam-kits') || document.getElementById('section-academic');
    } else if (catName === 'novels') {
      target = document.getElementById('section-novels') || document.getElementById('storeSearchContainer');
    } else if (catName === 'academic') {
      target = document.getElementById('section-academic') || document.getElementById('storeSearchContainer');
    } else if (catName === 'gear' || catName === 'backpack' || catName === 'backpacks' || catName === 'custom' || catName === 'resin' || catName === 'gifts' || catName === 'stationery') {
      target = document.getElementById('section-academic') || document.getElementById('storeSearchContainer');
    } else if (catName === 'digital') {
      target = document.getElementById('section-digital') || document.getElementById('storeSearchContainer');
    } else if (catName === 'coming-soon') {
      target = document.getElementById('section-coming-soon') || document.getElementById('storeSearchContainer');
    } else {
      target = document.getElementById('storeSearchContainer');
    }

    if (target) {
      const topOffset = 70; // offset for sticky nav
      const elementPosition = target.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - topOffset;
      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth'
      });
    }
  }, 100);
}
window.openStoreCategorySection = openStoreCategorySection;



function preBookViaWhatsApp(itemName) {
  const safeName = itemName || 'Upcoming Book / Copy';
  const msg = `Hi JK Study Hub! I want to pre-book and get notified when this item is available:%0A%0A` +
              `📦 *Item:* ${encodeURIComponent(safeName)}%0A` +
              `🏷️ *Pricing:* Less than Retail & Book Shop Price%0A` +
              `🚚 *Delivery:* Cash on Delivery across Kashmir%0A%0A` +
              `Please notify me first when stock arrives for this academic session!`;
  window.open(`https://wa.me/919622605714?text=${msg}`, '_blank');
}


function notifyComingSoon(itemName) {
  const safeName = itemName || 'This item';
  if (typeof showToast === 'function') {
    showToast(`⏳ ${safeName} is Coming Soon (Not Available Yet)! Tap 'Notify Me' to pre-book on WhatsApp.`);
  } else {
    alert(`⏳ ${safeName} is Coming Soon (Not Available Yet)!

We haven't opened sales yet. Tap WhatsApp to pre-book and get notified when stock arrives below retail price.`);
  }
}


function filterSchoolClassBooks(cls, btnEl) {
  activeSchoolBooksClass = cls || 'all';
  const tabs = document.querySelectorAll('.school-class-tab');
  tabs.forEach(t => {
    t.style.background = 'white';
    t.style.color = '#475569';
    t.style.borderColor = '#cbd5e1';
    t.classList.remove('active');
  });

  if (btnEl) {
    btnEl.style.background = '#1e3a8a';
    btnEl.style.color = 'white';
    btnEl.style.borderColor = '#1e3a8a';
    btnEl.classList.add('active');
  }

  const cards = document.querySelectorAll('#schoolBooksGrid .product-card');
  cards.forEach(card => {
    card.style.display = matchesSchoolBooksClass(card) ? 'flex' : 'none';
  });
}


// 1-Click WhatsApp Booklist & Custom School Syllabus Quote with Photo & Leads Tracking
let selectedBooklistPhotoData = null;

function handleBooklistFileSelect(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    selectedBooklistPhotoData = {
      name: file.name,
      size: (file.size / 1024).toFixed(1) + ' KB',
      dataUrl: e.target.result
    };
    const previewBox = document.getElementById('quotePhotoPreviewBox');
    const thumb = document.getElementById('quotePhotoThumb');
    const nameEl = document.getElementById('quotePhotoName');
    const labelEl = document.getElementById('quoteFileLabel');

    if (thumb) thumb.src = e.target.result;
    if (nameEl) nameEl.textContent = file.name;
    if (previewBox) previewBox.style.display = 'inline-flex';
    if (labelEl) labelEl.textContent = 'Change Photo';
  };
  reader.readAsDataURL(file);
}

function clearBooklistPhoto() {
  selectedBooklistPhotoData = null;
  const fileInput = document.getElementById('quoteBooklistFile');
  if (fileInput) fileInput.value = '';
  const previewBox = document.getElementById('quotePhotoPreviewBox');
  if (previewBox) previewBox.style.display = 'none';
  const labelEl = document.getElementById('quoteFileLabel');
  if (labelEl) labelEl.textContent = 'Snap / Upload Booklist Photo (Optional)';
}

function sendBooklistWhatsAppQuote() {
  const schoolEl = document.getElementById('quoteSchoolName');
  const classEl = document.getElementById('quoteClassSelect');
  const phoneEl = document.getElementById('quoteParentPhone');

  const school = schoolEl ? schoolEl.value.trim() : '';
  const classVal = classEl ? classEl.value.trim() : '';
  const phone = phoneEl ? phoneEl.value.trim() : '';

  // Record Lead into LocalStorage for Seller Dashboard
  const newLead = {
    id: 'LEAD-' + Date.now().toString().slice(-5),
    timestamp: new Date().toISOString(),
    school: school || 'General Inquiry',
    class: classVal || 'Not Specified',
    phone: phone || 'Shared on WhatsApp',
    hasPhoto: selectedBooklistPhotoData ? true : false,
    photoName: selectedBooklistPhotoData ? selectedBooklistPhotoData.name : null,
    status: 'New Inquiry'
  };

  try {
    const existing = JSON.parse(localStorage.getItem('jk_preorder_leads') || '[]');
    existing.unshift(newLead);
    localStorage.setItem('jk_preorder_leads', JSON.stringify(existing.slice(0, 500)));
  } catch(e) {}

  let message = 'Hi JK Study Hub! 👋 I want to order a School Books & Copies set at less than bookshop rates & less than MRP.';
  if (school) message += '\n🏫 *School Name:* ' + school;
  if (classVal) message += '\n📚 *Class:* ' + classVal;
  if (phone) message += '\n📞 *Parent WhatsApp:* ' + phone;
  if (selectedBooklistPhotoData) {
    message += '\n📷 *Booklist Photo:* I have selected my school booklist image (' + selectedBooklistPhotoData.name + ') and am attaching it here in this WhatsApp chat!';
  } else {
    message += '\n\nI will send our school syllabus / booklist photo in this chat. Please quote the complete bundle price and confirm delivery charges; orders of ₹1,499+ qualify for free delivery across Jammu & Kashmir.';
  }

  const sellerPhone = '919622605714';
  const url = 'https://wa.me/' + sellerPhone + '?text=' + encodeURIComponent(message);
  window.open(url, '_blank');

  if (typeof showToast === 'function') {
    showToast('✅ Inquiry noted! WhatsApp opened — please attach and send your booklist photo now.');
  }
}


// =========================================================
// INTERACTIVE SEMESTER BUNDLE CALCULATOR
// =========================================================
function getBundleSelection() {
  const copiesEl = document.getElementById('bundleCopiesSelect');
  const pensEl = document.getElementById('bundlePensSelect');
  const statEl = document.getElementById('bundleStationerySelect');

  const copiesOpt = copiesEl ? copiesEl.options[copiesEl.selectedIndex] : null;
  const pensOpt = pensEl ? pensEl.options[pensEl.selectedIndex] : null;
  const statOpt = statEl ? statEl.options[statEl.selectedIndex] : null;

  const copiesPrice = copiesOpt ? parseFloat(copiesOpt.getAttribute('data-price') || 0) : 0;
  const copiesMrp = copiesOpt ? parseFloat(copiesOpt.getAttribute('data-mrp') || 0) : 0;

  const pensPrice = pensOpt ? parseFloat(pensOpt.getAttribute('data-price') || 0) : 0;
  const pensMrp = pensOpt ? parseFloat(pensOpt.getAttribute('data-mrp') || 0) : 0;

  const statPrice = statOpt ? parseFloat(statOpt.getAttribute('data-price') || 0) : 0;
  const statMrp = statOpt ? parseFloat(statOpt.getAttribute('data-mrp') || 0) : 0;

  const totalOurPrice = copiesPrice + pensPrice + statPrice;
  const totalMrp = copiesMrp + pensMrp + statMrp;
  const savings = Math.max(0, totalMrp - totalOurPrice);
  const percentSaved = totalMrp > 0 ? Math.round((savings / totalMrp) * 100) : 0;

  const items = [];
  if (copiesOpt && copiesOpt.value !== 'none') items.push(copiesOpt.text);
  if (pensOpt && pensOpt.value !== 'none') items.push(pensOpt.text);
  if (statOpt && statOpt.value !== 'none') items.push(statOpt.text);

  return {
    items: items,
    ourPrice: totalOurPrice,
    mrp: totalMrp,
    savings: savings,
    percent: percentSaved
  };
}

function calculateBundleTotal() {
  const bundle = getBundleSelection();
  const mrpEl = document.getElementById('bundleMrpTotal');
  const priceEl = document.getElementById('bundlePriceTotal');
  const savingsEl = document.getElementById('bundleSavingsAmount');

  if (mrpEl) mrpEl.textContent = '₹' + bundle.mrp;
  if (priceEl) priceEl.textContent = '₹' + bundle.ourPrice;
  if (savingsEl) savingsEl.textContent = '₹' + bundle.savings + ' (' + bundle.percent + '% OFF)';
}

function orderCalculatedBundleWhatsApp() {
  const bundle = getBundleSelection();
  const summary = bundle.items.join(' + ');
  const message = 'Hi JK Study Hub! 👋 I want to order this Custom Semester Bundle at less than bookshop rates & less than MRP:\n\n' +
                  '📦 *Bundle Items:* ' + summary + '\n' +
                  '💰 *JK Study Hub Rate:* ₹' + bundle.ourPrice + ' (Shop MRP: ₹' + bundle.mrp + ')\n' +
                  '🎉 *Total Savings:* ₹' + bundle.savings + ' (' + bundle.percent + '% Saved!)\n' +
                  '🚚 *Delivery:* Cash on Delivery across Kashmir\n\n' +
                  'Please confirm my order!';

  const phone = '919622605714';
  window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(message), '_blank');
}

function checkoutCalculatedBundle() {
  const bundle = getBundleSelection();
  const bundleName = 'Custom Semester Bundle (' + bundle.items.join(' + ') + ')';
  openCheckout(bundleName, bundle.ourPrice, 'physical', 'bundle');
}

/* =========================================================================
   SHOPPABLE VIDEO ADS (aligned 9:16 row)
   ========================================================================= */
let g_shoppableReelsData = [];
let g_deployedReelsData = [];
let g_currentActiveFullscreenReel = null;
let g_reelsIntersectionObserver = null;

function loadAdsList(storageKey, jsonFile, jsonField) {
  return (async function () {
    try {
      const cached = localStorage.getItem(storageKey);
      if (cached !== null) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          const list = parsed.filter(reel => !/^reel-[1-4]$/.test(reel.id));
          if (list.length !== parsed.length) {
            try {
              localStorage.setItem(storageKey, JSON.stringify(list));
            } catch (error) {
              console.warn('Could not remove sample video ads from local storage:', error);
            }
          }
          if (list.length > 0) return list;
        }
      }
    } catch (e) {}
    try {
      const res = await fetch(jsonFile + '?v=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data[jsonField])) {
          return data[jsonField].filter(reel => !/^reel-[1-4]$/.test(reel.id));
        }
      }
    } catch (error) {
      console.error('Could not load video ads:', error);
    }
    return [];
  })();
}

async function loadShoppableReels() {
  if (!document.getElementById('shoppableReelsTrack')) return;
  g_shoppableReelsData = await loadAdsList('jk_shoppable_reels', 'reels.json', 'reels');
  g_deployedReelsData = g_shoppableReelsData.filter(reel => !reel.cloudManaged);
  await renderShoppableReels(g_shoppableReelsData);
  initRealtimeShoppableReelsSync();
}

function initRealtimeShoppableReelsSync() {
  if (typeof firebase === 'undefined' || !firebase.firestore || !firebase.apps || !firebase.apps.length) return;
  try {
    firebase.firestore().collection('shoppable_reels').onSnapshot(snapshot => {
      const reelsById = new Map(g_deployedReelsData.map(reel => [reel.id, reel]));
      snapshot.forEach(doc => {
        const reel = doc.data();
        if (reel && reel.id) reelsById.set(doc.id, { ...reel, id: doc.id, cloudManaged: true });
      });
      g_shoppableReelsData = Array.from(reelsById.values());
      try {
        localStorage.setItem('jk_shoppable_reels', JSON.stringify(g_shoppableReelsData));
      } catch (error) {
        console.warn('Could not cache shared video ads on this device:', error);
      }
      renderShoppableReels(g_shoppableReelsData);
    }, error => {
      console.error('Could not receive shared video ads from Firestore:', error);
    });
  } catch (error) {
    console.error('Could not set up shared video ads:', error);
  }
}

function adProductMeta(pName, fallbackThumb) {
  const cat = (typeof PRODUCT_CATALOG !== 'undefined' && PRODUCT_CATALOG[pName]) ? PRODUCT_CATALOG[pName] : {};
  const price = typeof getCustomPrice === 'function' ? getCustomPrice(pName, cat.price || 199) : (cat.price || 199);
  const mrp = typeof getCustomMrp === 'function' ? getCustomMrp(pName, cat.mrp || (price + 150)) : (cat.mrp || (price + 150));
  return { cat, price, mrp, thumb: fallbackThumb || cat.image || 'images/logo-app.png' };
}

function adCardOverlayHtml(pName, thumb, price, mrp, priceAttr) {
  const enc = encodeURIComponent(pName).replace(/'/g, '%27');
  const safeName = safeEscape(pName);
  const safeThumb = safeEscape(thumb);
  return `
        <div class="reel-bottom-overlay">
          <div class="reel-product-chip" onclick="event.stopPropagation(); buyReelProduct('${enc}')">
            <img src="${safeThumb}" alt="${safeName}" class="reel-thumb-img" onerror="this.src='images/logo-app.png'">
            <div class="reel-prod-meta">
              <div class="reel-prod-title" title="${safeName}">${safeName}</div>
              <div class="reel-prod-price-row">
                <span class="reel-price-now" data-${priceAttr}-price="${safeName}">₹${price}</span>
                <span class="reel-price-mrp" data-${priceAttr}-mrp="${safeName}" style="text-decoration:line-through; opacity:0.65; font-size:10.5px;">₹${mrp}</span>
              </div>
            </div>
          </div>
          <button type="button" class="reel-shop-now-btn" onclick="event.stopPropagation(); buyReelProduct('${enc}')">
            <i class="fa-solid fa-bag-shopping"></i> Shop now
          </button>
        </div>`;
}

async function renderShoppableReels(reels) {
  const container = document.getElementById('shoppableReelsTrack');
  if (!container) return;

  const activeReels = (reels || []).filter(r => r.active !== false);
  const parent = document.getElementById('shoppableReelsSection');
  if (activeReels.length === 0) {
    if (parent) parent.style.display = 'block';
    container.innerHTML = '<p class="reels-empty-state">No video ads yet.</p>';
    return;
  }
  if (parent) parent.style.display = 'block';

  let html = '';
  for (const reel of activeReels) {
    const pName = reel.productName;
    const meta = adProductMeta(pName, reel.posterUrl);
    const playUrl = (window.AdsMedia && typeof AdsMedia.resolveUrl === 'function')
      ? await AdsMedia.resolveUrl(reel.videoUrl)
      : (reel.videoUrl || '');
    html += `
      <div class="shoppable-reel-card" data-reel-id="${safeEscape(reel.id)}">
        <video class="reel-video-element" ${playUrl ? `src="${safeEscape(playUrl)}"` : ''} poster="${safeEscape(meta.thumb)}" preload="metadata" playsinline webkit-playsinline loop muted></video>
        <div class="reel-top-bar">
          <span class="reel-badge-pill">${safeEscape(reel.badge || '🔥 Watch & Shop')}</span>
          <button type="button" class="reel-mute-btn" onclick="event.stopPropagation(); toggleReelCardSound(this)" title="Sound on/off">
            <i class="fa-solid fa-volume-xmark"></i>
          </button>
        </div>
        <div class="reel-play-indicator">
          <i class="fa-solid fa-play"></i>
        </div>
        ${adCardOverlayHtml(pName, meta.thumb, meta.price, meta.mrp, 'reel-prod')}
      </div>`;
  }

  container.innerHTML = html;
  container.querySelectorAll('.shoppable-reel-card').forEach(card => {
    card.addEventListener('click', function (e) {
      if (e.target.closest('.reel-shop-now-btn') || e.target.closest('.reel-product-chip') || e.target.closest('.reel-mute-btn')) return;
      openAdWatchModal(card.getAttribute('data-reel-id'));
    });
  });
  initReelsIntersectionObserver(container);
}

function initReelsIntersectionObserver(container) {
  if (g_reelsIntersectionObserver) {
    try { g_reelsIntersectionObserver.disconnect(); } catch(e) {}
  }
  if (!('IntersectionObserver' in window)) return;

  g_reelsIntersectionObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      const card = entry.target;
      const video = card.querySelector('video');
      if (!video) return;

      if (entry.isIntersecting && entry.intersectionRatio >= 0.4) {
        const p = video.play();
        if (p !== undefined) {
          p.catch(() => {});
        }
        card.classList.remove('paused');
      } else {
        video.pause();
        card.classList.add('paused');
      }
    });
  }, {
    threshold: [0.1, 0.4, 0.8]
  });

  container.querySelectorAll('.shoppable-reel-card').forEach(card => {
    g_reelsIntersectionObserver.observe(card);
  });
}

function toggleReelCardSound(btn) {
  const card = btn.closest('.shoppable-reel-card');
  if (!card) return;
  const video = card.querySelector('video');
  if (!video) return;
  video.muted = !video.muted;
  if (!video.muted) {
    const playPromise = video.play();
    if (playPromise) playPromise.catch(function () {});
    card.classList.remove('paused');
  }
  const icon = btn.querySelector('i');
  if (icon) {
    icon.className = video.muted ? 'fa-solid fa-volume-xmark' : 'fa-solid fa-volume-high';
  }
}

function buyReelProduct(encodedName) {
  const pName = decodeURIComponent(encodedName);
  const cat = (typeof PRODUCT_CATALOG !== 'undefined' && PRODUCT_CATALOG[pName]) ? PRODUCT_CATALOG[pName] : {};
  const price = typeof getCustomPrice === 'function' ? getCustomPrice(pName, cat.price || 199) : (cat.price || 199);
  const catType = cat.category || 'books';
  if (typeof openCheckout === 'function') {
    openCheckout(pName, price, 'physical', catType);
  }
}

function scrollReelsTrack(dir) {
  const track = document.getElementById('shoppableReelsTrack');
  const card = track && track.querySelector('.shoppable-reel-card');
  if (!track || !card) return;
  const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
  track.scrollBy({ left: (card.getBoundingClientRect().width + gap) * dir, behavior: 'smooth' });
}

async function openAdWatchModal(itemId) {
  const modal = document.getElementById('adWatchModal');
  const videoEl = document.getElementById('adWatchVideo');
  const shopBtn = document.getElementById('adWatchShopBtn');
  if (!modal || !itemId) return;

  const reel = (g_shoppableReelsData || []).find(item => item.id === itemId);
  if (!reel) return;
  const productName = reel.productName;
  let playUrl = '';
  try {
    playUrl = window.AdsMedia ? await AdsMedia.resolveUrl(reel.videoUrl) : reel.videoUrl;
  } catch (error) {
    console.error('Could not load the selected ad video:', error);
    const message = 'This video could not be loaded from browser storage. Try refreshing the store.';
    if (typeof showToast === 'function') showToast(message);
    else alert(message);
    return;
  }
  if (!playUrl) {
    const message = 'This video file is missing from this browser. Upload it again on the seller device.';
    if (typeof showToast === 'function') showToast(message);
    else alert(message);
    return;
  }
  if (videoEl) {
    videoEl.style.display = 'block';
    videoEl.src = playUrl;
    videoEl.muted = false;
    videoEl.controls = true;
    const p = videoEl.play();
    if (p) p.catch(function (error) {
      console.warn('Video playback did not start automatically:', error);
    });
  }
  document.querySelectorAll('#shoppableReelsTrack video').forEach(function (v) { v.pause(); });

  if (shopBtn) {
    shopBtn.onclick = function () {
      closeAdWatchModal();
      buyReelProduct(encodeURIComponent(productName));
    };
  }
  modal.classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeAdWatchModal(evt) {
  if (evt && evt.target && evt.target.id !== 'adWatchModal' && evt.type === 'click' && !evt.target.classList.contains('ad-watch-close') && evt.currentTarget && evt.currentTarget.id !== 'adWatchModal') {
    return;
  }
  const modal = document.getElementById('adWatchModal');
  const videoEl = document.getElementById('adWatchVideo');
  if (videoEl) {
    videoEl.pause();
    videoEl.removeAttribute('src');
  }
  if (modal) modal.classList.remove('open');
  document.body.style.overflow = '';
}

function openFullscreenReel(reelId) {
  openAdWatchModal(reelId);
}
function closeFullscreenReel() { closeAdWatchModal(); }
function closeFullscreenReelOnBackdrop() { closeAdWatchModal(); }
function toggleFullscreenReelSound() {}
function handleFullscreenReelShopNow() {}

function syncShoppableReelsPrices() {
  function patch(list, attr) {
    (list || []).forEach(function (item) {
      const pName = item.productName;
      const meta = adProductMeta(pName);
      const priceEl = document.querySelector(`[data-${attr}-price="${pName}"]`);
      const mrpEl = document.querySelector(`[data-${attr}-mrp="${pName}"]`);
      if (priceEl) priceEl.innerText = '₹' + meta.price;
      if (mrpEl) mrpEl.innerText = '₹' + meta.mrp;
    });
  }
  patch(g_shoppableReelsData, 'reel-prod');
}

function onStoreReady() {
  const storeCatalog = document.getElementById('hubStoreCatalog');
  if (storeCatalog && !storeCatalog.querySelector('.hub-store-catalog-layout')) {
    const layout = document.createElement('div');
    layout.className = 'hub-store-catalog-layout';
    const catalogContent = document.createElement('div');
    catalogContent.className = 'hub-store-catalog-main';
    layout.append(catalogContent);
    storeCatalog.appendChild(layout);
    Array.from(storeCatalog.childNodes)
      .filter(node => node !== layout)
      .forEach(node => catalogContent.appendChild(node));
  }
  try {
    localStorage.removeItem('jk_shoppable_photos');
  } catch (error) {
    console.warn('Could not clear retired photo-ad data from this browser:', error);
  }
  applyCustomPricesToStorefront();
  applyStockOverridesToStorefront();
  handleStoreLiveSearch(document.getElementById('storeSearchInput')?.value || '');
  if (document.getElementById('bundleCopiesSelect')) {
    calculateBundleTotal();
  }
  loadShoppableReels();
}

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') closeAdWatchModal();
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', onStoreReady);
} else {
  onStoreReady();
}
