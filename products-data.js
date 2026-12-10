// =========================================================================
// JK STUDY HUB — HARDCODED, DEEP-FROZEN SINGLE SOURCE OF TRUTH CATALOG
// Do not mutate at runtime. All prices, MRPs, and products are read-only.
// =========================================================================
(function (globalScope) {
  function deepFreeze(obj) {
    if (obj === null || typeof obj !== "object") return obj;
    Object.keys(obj).forEach(function (key) {
      deepFreeze(obj[key]);
    });
    return Object.freeze(obj);
  }

  function normalizeCatalogKey(value) {
    return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  var RAW_CATALOG = [
  {
    "id": "PRD-1792043438782",
    "name": "Spectra paper A4",
    "title": "Spectra paper A4",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 249,
    "mrp": 349,
    "badge": "✨ Fresh Stock",
    "desc": "Premium A4 sheets, best for printing notes and documents",
    "image": "images/products/spectra-paper-a4-1.jpg",
    "photos": [
      "images/products/spectra-paper-a4-1.jpg",
      "images/products/spectra-paper-a4-2.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1792077265980",
    "name": "DOMS COLOUR PENCILS",
    "title": "DOMS COLOUR PENCILS",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 39,
    "mrp": 59,
    "badge": "🔥 Bestseller",
    "desc": "Doms colour pencils For Good drawing Unbreakable,premium, original.",
    "image": "images/products/doms-colour-pencils-1.jpg",
    "photos": [
      "images/products/doms-colour-pencils-1.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1792077365690",
    "name": "DOMS SMALL COLOUR PENCILS",
    "title": "DOMS SMALL COLOUR PENCILS",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 26,
    "mrp": 39,
    "badge": "🔥 Bestseller",
    "desc": "DOMS highly demanded Small Pencil colours, Original high Quality Colour.",
    "image": "images/products/doms-small-colour-pencils-1.jpg",
    "photos": [
      "images/products/doms-small-colour-pencils-1.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1792077436674",
    "name": "Classmate Geometry Box",
    "title": "Classmate Geometry Box",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 185,
    "mrp": 200,
    "badge": "✨ Featured",
    "desc": "CLASSMATE Geometry Box, Mathematical Tools scales And formula sheet in it.",
    "image": "images/products/classmate-geometry-box-1.jpg",
    "photos": [
      "images/products/classmate-geometry-box-1.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1792077512334",
    "name": "WATER COLOURS DOMS",
    "title": "WATER COLOURS DOMS",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 59,
    "mrp": 70,
    "badge": "✨ Fresh Stock",
    "desc": "Water colours Doms, For water drawing painting and diagrams...",
    "image": "images/products/water-colours-doms-1.jpg",
    "photos": [
      "images/products/water-colours-doms-1.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1792077609528",
    "name": "DOMS GLUE STICK 10 PCS",
    "title": "DOMS GLUE STICK 10 PCS",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 110,
    "mrp": 149,
    "badge": "🔥 Bestseller",
    "desc": "Newly launched,good quality Glue For sticking the notes diagrams and photographs",
    "image": "images/products/doms-glue-stick-10-pcs-1.jpg",
    "photos": [
      "images/products/doms-glue-stick-10-pcs-1.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1792077729941",
    "isCombo": true,
    "name": "NIXON DOMS PEN BUNDLE",
    "title": "NIXON DOMS PEN BUNDLE",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 112,
    "mrp": 149,
    "badge": "✨ Fresh Stock",
    "desc": "SMOOTH INXON PENS Bundle JUST ARRIVED GOOD QUALITY NOTES WRITTING AND BEAT FOR BOARD EXAMS",
    "image": "images/products/nixon-doms-pen-bundle-1.jpg",
    "photos": [
      "images/products/nixon-doms-pen-bundle-1.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1792077813239",
    "name": "PENCILS",
    "title": "PENCILS",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 79,
    "mrp": 99,
    "badge": "✨ Fresh Stock",
    "desc": "DOMS PENCILS PACK, Dark and neat handwriting pencils for students",
    "image": "images/products/pencils-1.jpg",
    "photos": [
      "images/products/pencils-1.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795461871490",
    "name": "Wesley Milestone Backpack (Grey & Black)",
    "title": "Wesley Milestone Backpack (Grey & Black)",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 899,
    "mrp": 1499,
    "badge": "✨ Fresh Stock",
    "desc": "PREMIUM BACKPACK FOR SCHOOL AND LAPTOP",
    "image": "images/products/wesley-milestone-backpack.jpg",
    "photos": [
      "images/products/wesley-milestone-backpack.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795462446020",
    "name": "Customisable Name LED Temperature Smart Water Bottle (500ml, Matte Black)",
    "title": "Customisable Name LED Temperature Smart Water Bottle (500ml, Matte Black)",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 379,
    "mrp": 599,
    "badge": "⚡ Fast Dispatch",
    "desc": "Customisable Name LED Temperature Display Insulated Water Bottle (500ml, Matte Black). Personalised with permanent laser engraving — ideal for students, office use, coaching, and gifting!",
    "image": "images/products/customisable-led-water-bottle.jpg",
    "photos": [
      "images/products/customisable-led-water-bottle.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795529389552",
    "name": "SPIRAL COPIES SET OF 6 (302-PAGES)",
    "title": "SPIRAL COPIES SET OF 6 (302-PAGES)",
    "category": "school-copies",
    "classLevel": "",
    "author": "",
    "price": 929,
    "mrp": 990,
    "badge": "🔥 Bestseller",
    "desc": "SET OF 6 SPIRAL COPIES 300+ PAGES",
    "image": "images/products/spiral-copies-set-of-6.jpg",
    "photos": [
      "images/products/spiral-copies-set-of-6.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795444930762",
    "isCombo": true,
    "name": "CLASS 10TH BOOK SET",
    "title": "CLASS 10TH BOOK SET",
    "category": "school-books",
    "classLevel": "10",
    "author": "",
    "price": 1150,
    "mrp": 1999,
    "badge": "🔥 Bestseller",
    "desc": "Complete JKBOSE Class 10th Textbook Set – 2027 Edition",
    "image": "images/products/class-10th-book-set.jpg",
    "photos": [
      "images/products/class-10th-book-set.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795446625545",
    "isCombo": true,
    "name": "CLASS 11TH-MED BOOK SET",
    "title": "CLASS 11TH-MED BOOK SET",
    "category": "school-books",
    "classLevel": "11",
    "author": "",
    "price": 750,
    "mrp": 1499,
    "badge": "⚡ Fast Dispatch",
    "desc": "JKBOSE class 11th medical stream book set",
    "image": "images/products/class-11th-med-book-set.jpg",
    "photos": [
      "images/products/class-11th-med-book-set.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795447526751",
    "isCombo": true,
    "name": "CLASS 12TH-MED BOOK SET",
    "title": "CLASS 12TH-MED BOOK SET",
    "category": "school-books",
    "classLevel": "12",
    "author": "",
    "price": 750,
    "mrp": 1499,
    "badge": "🔥 Bestseller",
    "desc": "JKBOSE class 12th medical stream book set",
    "image": "images/products/class-12th-med-book-set.jpg",
    "photos": [
      "images/products/class-12th-med-book-set.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795449320075",
    "isCombo": true,
    "name": "CLASS 11TH NON-MED BOOK SET",
    "title": "CLASS 11TH NON-MED BOOK SET",
    "category": "school-books",
    "classLevel": "11",
    "author": "",
    "price": 1000,
    "mrp": 1999,
    "badge": "🔥 Bestseller",
    "desc": "JKBOSE CLASS 11th NON-MEDICAL BOOK SET",
    "image": "images/products/class-11th-non-med-book-set.jpg",
    "photos": [
      "images/products/class-11th-non-med-book-set.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795449535662",
    "isCombo": true,
    "name": "CLASS 12TH NON-MED BOOK SET",
    "title": "CLASS 12TH NON-MED BOOK SET",
    "category": "school-books",
    "classLevel": "12",
    "author": "",
    "price": 1000,
    "mrp": 1999,
    "badge": "✨ Featured",
    "desc": "JKBOSE CLASS 12TH NON-MEDICAL BOOK SET",
    "image": "images/products/class-12th-non-med-book-set.jpg",
    "photos": [
      "images/products/class-12th-non-med-book-set.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795450473067",
    "isCombo": true,
    "name": "CLASS 9TH BOOK SET",
    "title": "CLASS 9TH BOOK SET",
    "category": "school-books",
    "classLevel": "9",
    "author": "",
    "price": 1019,
    "mrp": 1499,
    "badge": "📚 Board Exam 2026",
    "desc": "JKBOSE CLASS 9TH COMPLETE BOOK SET 2027",
    "image": "images/products/class-9th-book-set.jpg",
    "photos": [
      "images/products/class-9th-book-set.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795450742606",
    "isCombo": true,
    "name": "CLASS 11TH-HUMANITIES BOOK SET",
    "title": "CLASS 11TH-HUMANITIES BOOK SET",
    "category": "school-books",
    "classLevel": "11",
    "author": "",
    "price": 1199,
    "mrp": 1999,
    "badge": "✨ Featured",
    "desc": "JKBOSE CLASS 11TH HUMANITIES BOOK SET",
    "image": "images/products/class-11th-humanities-book-set.jpg",
    "photos": [
      "images/products/class-11th-humanities-book-set.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795450948664",
    "isCombo": true,
    "name": "CLASS 12TH-HUMANITIES BOOK SET",
    "title": "CLASS 12TH-HUMANITIES BOOK SET",
    "category": "school-books",
    "classLevel": "12",
    "author": "",
    "price": 1199,
    "mrp": 1999,
    "badge": "🔥 Bestseller",
    "desc": "JKBOSE CLASS 12TH HUMANITIES STREAM COMPLETE BOOK SET",
    "image": "images/products/class-12th-humanities-book-set.jpg",
    "photos": [
      "images/products/class-12th-humanities-book-set.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795519089371",
    "name": "FOUNDATION COURSE CLASS 10TH",
    "title": "FOUNDATION COURSE CLASS 10TH",
    "category": "school-books",
    "classLevel": "10",
    "author": "",
    "price": 349,
    "mrp": 400,
    "badge": "🔥 Bestseller",
    "desc": "FOUNDATION COURSE CLASS 10TH",
    "image": "images/products/foundation-course-physics-10th.jpg",
    "photos": [
      "images/products/foundation-course-physics-10th.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795519287298",
    "name": "CLASS 10TH-BIO FOUNDATION COURSE",
    "title": "CLASS 10TH-BIO FOUNDATION COURSE",
    "category": "school-books",
    "classLevel": "10",
    "author": "",
    "price": 499,
    "mrp": 600,
    "badge": "🔥 Bestseller",
    "desc": "CLASS 1OTH-BIO FOUNDATION COURSE",
    "image": "images/products/foundation-course-bio-10th.jpg",
    "photos": [
      "images/products/foundation-course-bio-10th.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795519561610",
    "name": "CHEMISTRY MTG BOOK FOUNDATION COURSE",
    "title": "CHEMISTRY MTG BOOK FOUNDATION COURSE",
    "category": "school-books",
    "classLevel": "10",
    "author": "",
    "price": 499,
    "mrp": 550,
    "badge": "🔥 Bestseller",
    "desc": "CHEMISTRY MTG BOOK FOUNDATION COURSE CLASS 10TH",
    "image": "images/products/foundation-course-chem-10th.jpg",
    "photos": [
      "images/products/foundation-course-chem-10th.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795543976195",
    "name": "MODERN-PERIODIC TABLE",
    "title": "MODERN-PERIODIC TABLE",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 19,
    "mrp": 19,
    "badge": "✨ Featured",
    "desc": "MODERN PERIODIC TABLE",
    "image": "images/products/modern-periodic-table.jpg",
    "photos": [
      "images/products/modern-periodic-table.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795545264747",
    "name": "BASIC CALCULATOR",
    "title": "BASIC CALCULATOR",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 80,
    "mrp": 129,
    "badge": "🔥 Bestseller",
    "desc": "CALCULATOR BASIC FOR STUDENTS",
    "image": "images/products/basic-calculator.jpg",
    "photos": [
      "images/products/basic-calculator.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795545713872",
    "name": "TRANSPARENT FILE (COVER SET OF 4 )",
    "title": "TRANSPARENT FILE (COVER SET OF 4 )",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 64,
    "mrp": 64,
    "badge": "⚡ Fast Dispatch",
    "desc": "SET OF 4 FILE-COVER",
    "image": "images/products/transparent-file-cover-4.jpg",
    "photos": [
      "images/products/transparent-file-cover-4.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795545966154",
    "name": "STICKY NOTES",
    "title": "STICKY NOTES",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 149,
    "mrp": 199,
    "badge": "🔥 Bestseller",
    "desc": "1 PACK OF FOUR COLOURED STICKY NOTES",
    "image": "images/products/sticky-notes-pack.jpg",
    "photos": [
      "images/products/sticky-notes-pack.jpg",
      "images/products/sticky-notes-pack-2.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795546693982",
    "name": "GLUE GUN",
    "title": "GLUE GUN",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 249,
    "mrp": 349,
    "badge": "✨ Fresh Stock",
    "desc": "Get quick, reliable bonding for all your DIY crafts, school projects, and everyday household repairs with this compact 20W Hot Melt Glue Gun.",
    "image": "images/products/glue-gun-20w.jpg",
    "photos": [
      "images/products/glue-gun-20w.jpg",
      "images/products/glue-gun-20w-2.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795549591672",
    "name": "EXAM CLIPBOARD (TRANSPARENT)",
    "title": "EXAM CLIPBOARD (TRANSPARENT)",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 139,
    "mrp": 199,
    "badge": "🔥 Bestseller",
    "desc": "CRYSTAL CLEAR EXAM CLIPBOARD",
    "image": "images/products/exam-clipboard-transparent.jpg",
    "photos": [
      "images/products/exam-clipboard-transparent.jpg",
      "images/products/exam-clipboard-transparent-2.jpg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795556057443",
    "name": "ERASERS (DUST FREE)",
    "title": "ERASERS (DUST FREE)",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 50,
    "mrp": 60,
    "badge": "✨ Fresh Stock",
    "desc": "PACK OF DUST FREE ERASERS",
    "image": "images/products/erasers-dust-free-7443-1.webp",
    "photos": [
      "images/products/erasers-dust-free-7443-1.webp",
      "images/products/erasers-dust-free-7443-2.webp",
      "images/products/erasers-dust-free-7443-3.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795558780311",
    "name": "TRANSPARENT BOOK COVER ROLL SET OF (4)",
    "title": "TRANSPARENT BOOK COVER ROLL SET OF (4)",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 249,
    "mrp": 329,
    "badge": "🔥 Bestseller",
    "desc": "CRYSTAL CLEAR TRANSPARENT BOOK COVER",
    "image": "images/products/transparent-book-cover-roll-set-of-4-0311-1.webp",
    "photos": [
      "images/products/transparent-book-cover-roll-set-of-4-0311-1.webp",
      "images/products/transparent-book-cover-roll-set-of-4-0311-2.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795581538573",
    "name": "FLAIR Writometer 0.6mm Ball Pen Box Pack (5)",
    "title": "FLAIR Writometer 0.6mm Ball Pen Box Pack (5)",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 125,
    "mrp": 149,
    "badge": "🔥 Bestseller",
    "desc": "PACK OF 5 SMOOTH WRITOMETER BALL PENS",
    "image": "images/products/flair-writometer-0-6mm-ball-pen-box-pack-5-8573-1.webp",
    "photos": [
      "images/products/flair-writometer-0-6mm-ball-pen-box-pack-5-8573-1.webp",
      "images/products/flair-writometer-0-6mm-ball-pen-box-pack-5-8573-2.webp",
      "images/products/flair-writometer-0-6mm-ball-pen-box-pack-5-8573-3.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795581697403",
    "name": "PHOTO ALBUM (50) PHOTOGRAPHS",
    "title": "PHOTO ALBUM (50) PHOTOGRAPHS",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 649,
    "mrp": 799,
    "badge": "🔥 Bestseller",
    "desc": "PHOTO ALBUM PACK OF 50",
    "image": "images/products/photo-album-50-photographs-7403-1.webp",
    "photos": [
      "images/products/photo-album-50-photographs-7403-1.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795581956911",
    "name": "STAPLAR HP-45",
    "title": "STAPLAR HP-45",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 299,
    "mrp": 349,
    "badge": "📚 Board Exam 2026",
    "desc": "Kangaro Hp-45 Heavy Duty Plier Stapler With Metal Body",
    "image": "images/products/staplar-hp-45-6911-1.webp",
    "photos": [
      "images/products/staplar-hp-45-6911-1.webp",
      "images/products/staplar-hp-45-6911-2.webp",
      "images/products/staplar-hp-45-6911-3.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795582212389",
    "name": "HD-10D All Metal Stapler",
    "title": "HD-10D All Metal Stapler",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 99,
    "mrp": 129,
    "badge": "✨ Fresh Stock",
    "desc": "Standard Stapler with Quick Loading Mechanism | Sturdy &",
    "image": "images/products/hd-10d-all-metal-stapler-2389-1.webp",
    "photos": [
      "images/products/hd-10d-all-metal-stapler-2389-1.webp",
      "images/products/hd-10d-all-metal-stapler-2389-2.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795584315974",
    "name": "LONG SINGLE-LINE COPIES (200+) PAGES PACK OF 12",
    "title": "LONG SINGLE-LINE COPIES (200+) PAGES PACK OF 12",
    "category": "school-copies",
    "classLevel": "",
    "author": "",
    "price": 799,
    "mrp": 899,
    "badge": "✨ Fresh Stock",
    "desc": "BUNDLE OF 12-LONG SINGLE LINE COPIES",
    "image": "images/products/long-single-line-copies-200-pages-pack-of-12-5974-1.webp",
    "photos": [
      "images/products/long-single-line-copies-200-pages-pack-of-12-5974-1.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795584775732",
    "name": "DOUBLE SIDED TAPE",
    "title": "DOUBLE SIDED TAPE",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 49,
    "mrp": 99,
    "badge": "✨ Fresh Stock",
    "desc": "EASY TO STICK&HOLD DOUBLE SIDED TAPE",
    "image": "images/products/double-sided-tape-5732-1.webp",
    "photos": [
      "images/products/double-sided-tape-5732-1.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795584979082",
    "name": "WHITE BOARD MARKER AND DUSTER",
    "title": "WHITE BOARD MARKER AND DUSTER",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 129,
    "mrp": 149,
    "badge": "✨ Fresh Stock",
    "desc": "SMOOTH MARKER AND DUSTER FOR WHITE BOARD",
    "image": "images/products/white-board-marker-and-duster-9082-1.webp",
    "photos": [
      "images/products/white-board-marker-and-duster-9082-1.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795585303230",
    "name": "JKBOSE-CLASS 8TH BOOK-SET",
    "title": "JKBOSE-CLASS 8TH BOOK-SET",
    "category": "school-books",
    "classLevel": "8",
    "author": "",
    "price": 1399,
    "mrp": 1599,
    "badge": "🔥 Bestseller",
    "desc": "JKBOSE 8TH CLASS COMPLETE BOOK SET",
    "image": "images/products/jkbose-class-8th-book-set-3230-1.webp",
    "photos": [
      "images/products/jkbose-class-8th-book-set-3230-1.webp",
      "images/products/jkbose-class-8th-book-set-3230-2.webp",
      "images/products/jkbose-class-8th-book-set-3230-3.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795585631405",
    "name": "6-FOUR-LINE COPIES",
    "title": "6-FOUR-LINE COPIES",
    "category": "school-copies",
    "classLevel": "",
    "author": "",
    "price": 299,
    "mrp": 350,
    "badge": "🔥 Bestseller",
    "desc": "HIGH CLASS GSM FOUR LINE COPIES SET OF 6",
    "image": "images/products/6-four-line-copies-1405-1.webp",
    "photos": [
      "images/products/6-four-line-copies-1405-1.webp",
      "images/products/6-four-line-copies-1405-2.webp",
      "images/products/6-four-line-copies-1405-3.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795594881775",
    "isCombo": true,
    "name": "CLASS 11TH HUMANITIES SPIRAL COPIES BUNDLE",
    "title": "CLASS 11TH HUMANITIES SPIRAL COPIES BUNDLE",
    "category": "school-copies",
    "classLevel": "11",
    "author": "",
    "price": 1299,
    "mrp": 1599,
    "badge": "📚 Board Exam 2026",
    "desc": "SPIRAL BUNDLE OF NOTE BOOKS FOR CLASS 11TH HUMANITIES",
    "image": "images/products/class-11th-humanities-spiral-copies-bundle-1775-1.webp",
    "photos": [
      "images/products/class-11th-humanities-spiral-copies-bundle-1775-1.webp",
      "images/products/class-11th-humanities-spiral-copies-bundle-1775-2.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795614169387",
    "name": "NOORANI QAYIDA",
    "title": "NOORANI QAYIDA",
    "category": "academic",
    "classLevel": "",
    "author": "",
    "price": 20,
    "mrp": 29,
    "badge": "✨ Fresh Stock",
    "desc": "NOORANI QAYIDA BOOK",
    "image": "images/products/noorani-qayida-9387-1.webp",
    "photos": [
      "images/products/noorani-qayida-9387-1.webp",
      "images/products/noorani-qayida-9387-2.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795614437439",
    "name": "JKSSB CLASS IV (MTS AND SANITATION)",
    "title": "JKSSB CLASS IV (MTS AND SANITATION)",
    "category": "academic",
    "classLevel": "",
    "author": "",
    "price": 299,
    "mrp": 399,
    "badge": "✨ Fresh Stock",
    "desc": "JKSSB NOTES FOR CLASS IV EXAM",
    "image": "images/products/jkssb-class-iv-mts-and-sanitation-7439-1.webp",
    "photos": [
      "images/products/jkssb-class-iv-mts-and-sanitation-7439-1.webp",
      "images/products/jkssb-class-iv-mts-and-sanitation-7439-2.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795614875973",
    "name": "CELLO COLOUR UP KARYONS",
    "title": "CELLO COLOUR UP KARYONS",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 49,
    "mrp": 69,
    "badge": "✨ Fresh Stock",
    "desc": "16 karyons pack of one",
    "image": "images/products/cello-colour-up-karyons-5973-1.webp",
    "photos": [
      "images/products/cello-colour-up-karyons-5973-1.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795616915386",
    "name": "WATER COLOUR PENS",
    "title": "WATER COLOUR PENS",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 29,
    "mrp": 29,
    "badge": "✨ Fresh Stock",
    "desc": "WATER COLOUR PENS SET OF 12 SHADES",
    "image": "images/products/water-colour-pens-5386-1.webp",
    "photos": [
      "images/products/water-colour-pens-5386-1.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795617536201",
    "name": "CUSTOMISE BIRTHDAY FRAME FOR GIFTS",
    "title": "CUSTOMISE BIRTHDAY FRAME FOR GIFTS",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 249,
    "mrp": 299,
    "badge": "⚡ Fast Dispatch",
    "desc": "CUSTOMISE BIRTHDAY PHOTO-FRAME",
    "image": "images/products/customise-birthday-frame-for-gifts-6201-1.webp",
    "photos": [
      "images/products/customise-birthday-frame-for-gifts-6201-1.webp",
      "images/products/customise-birthday-frame-for-gifts-6201-2.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795618093207",
    "name": "7 ROUND TRY-GRIP BRUSHES",
    "title": "7 ROUND TRY-GRIP BRUSHES",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 165,
    "mrp": 175,
    "badge": "✨ Fresh Stock",
    "desc": "7 BUNDLE OF TRY-GRIP BRUSHES",
    "image": "images/products/7-round-try-grip-brushes-3207-1.webp",
    "photos": [
      "images/products/7-round-try-grip-brushes-3207-1.webp",
      "images/products/7-round-try-grip-brushes-3207-2.webp",
      "images/products/7-round-try-grip-brushes-3207-3.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795618920264",
    "name": "HAUSER GERMANY 10 COLOUR INK PENS",
    "title": "HAUSER GERMANY 10 COLOUR INK PENS",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 99,
    "mrp": 100,
    "badge": "✨ Fresh Stock",
    "desc": "XtraOrdinary Pens for an extraordinary you!",
    "image": "images/products/hauser-germany-10-colour-ink-pens-0264-1.webp",
    "photos": [
      "images/products/hauser-germany-10-colour-ink-pens-0264-1.webp",
      "images/products/hauser-germany-10-colour-ink-pens-0264-2.webp",
      "images/products/hauser-germany-10-colour-ink-pens-0264-3.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795619218194",
    "name": "CELLO ROYAL FOUNTAIN PEN",
    "title": "CELLO ROYAL FOUNTAIN PEN",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 99,
    "mrp": 100,
    "badge": "✨ Featured",
    "desc": "3 JUMBOO CARTRIDGES,FREE INK CONVERTER , STYLISH METAL CLIP..",
    "image": "images/products/cello-royal-fountain-pen-8194-1.webp",
    "photos": [
      "images/products/cello-royal-fountain-pen-8194-1.webp",
      "images/products/cello-royal-fountain-pen-8194-2.webp",
      "images/products/cello-royal-fountain-pen-8194-3.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795619416750",
    "name": "APSARA STENO HB-PENCILS",
    "title": "APSARA STENO HB-PENCILS",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 56,
    "mrp": 60,
    "badge": "✨ Fresh Stock",
    "desc": "SMOOTH APSARA STENO PENCILS",
    "image": "images/products/apsara-steno-hb-pencils-6750-1.webp",
    "photos": [
      "images/products/apsara-steno-hb-pencils-6750-1.webp",
      "images/products/apsara-steno-hb-pencils-6750-2.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795619606187",
    "name": "ODDY ROLLER PEN FREE INK SYSTEM",
    "title": "ODDY ROLLER PEN FREE INK SYSTEM",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 97,
    "mrp": 100,
    "badge": "✨ Fresh Stock",
    "desc": "10 ROLLER PENS WITH INK SYSTEM",
    "image": "images/products/oddy-roller-pen-free-ink-system-6187-1.webp",
    "photos": [
      "images/products/oddy-roller-pen-free-ink-system-6187-1.webp",
      "images/products/oddy-roller-pen-free-ink-system-6187-2.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795620111714",
    "name": "FEVICRYL PASTEL ACRYLIC COLOURS",
    "title": "FEVICRYL PASTEL ACRYLIC COLOURS",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 145,
    "mrp": 180,
    "badge": "⚡ Fast Dispatch",
    "desc": "6 COLOURS:- PEACH,YELLOW,MINT,LAVENDER,AQUA & PINK",
    "image": "images/products/fevicryl-pastel-acrylic-colours-1714-1.webp",
    "photos": [
      "images/products/fevicryl-pastel-acrylic-colours-1714-1.webp",
      "images/products/fevicryl-pastel-acrylic-colours-1714-2.webp",
      "images/products/fevicryl-pastel-acrylic-colours-1714-3.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795620386367",
    "name": "DOMS MODELLING DOUGH 10-SHADES",
    "title": "DOMS MODELLING DOUGH 10-SHADES",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 80,
    "mrp": 85,
    "badge": "✨ Fresh Stock",
    "desc": "DOUGH 10 SHADES DOMS",
    "image": "images/products/doms-modelling-dough-10-shades-6367-1.webp",
    "photos": [
      "images/products/doms-modelling-dough-10-shades-6367-1.webp",
      "images/products/doms-modelling-dough-10-shades-6367-2.webp",
      "images/products/doms-modelling-dough-10-shades-6367-3.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795620825826",
    "name": "CLASSMATE GEOMETRY BOX (DELUXE PACK)",
    "title": "CLASSMATE GEOMETRY BOX (DELUXE PACK)",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 369,
    "mrp": 400,
    "badge": "🔥 Bestseller",
    "desc": "MATHAMETICAL DRAWING INSTRUMENTS INCLUDING PEN PENCIL",
    "image": "images/products/classmate-geometry-box-5826-1.webp",
    "photos": [
      "images/products/classmate-geometry-box-5826-1.webp",
      "images/products/classmate-geometry-box-5826-2.webp",
      "images/products/classmate-geometry-box-5826-3.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795620958446",
    "name": "MILAN DELUXE ACCOUNTS BOOK",
    "title": "MILAN DELUXE ACCOUNTS BOOK",
    "category": "school-copies",
    "classLevel": "",
    "author": "",
    "price": 349,
    "mrp": 399,
    "badge": "✨ Fresh Stock",
    "desc": "ACCOUNTS BOOK/ ATTENDANCE REGISTER BOOK",
    "image": "images/products/milan-deluxe-accounts-book-8446-1.webp",
    "photos": [
      "images/products/milan-deluxe-accounts-book-8446-1.webp",
      "images/products/milan-deluxe-accounts-book-8446-2.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795621134340",
    "name": "GEOMETRY BOX",
    "title": "GEOMETRY BOX",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 199,
    "mrp": 219,
    "badge": "✨ Fresh Stock",
    "desc": "ODDY GEOMETRY, METHAMETIICAL TOOL",
    "image": "images/products/geometry-box-4340-1.webp",
    "photos": [
      "images/products/geometry-box-4340-1.webp",
      "images/products/geometry-box-4340-2.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795621348867",
    "name": "CALLIGRAPHY DUAL TIP BRUSH PEN",
    "title": "CALLIGRAPHY DUAL TIP BRUSH PEN",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 243,
    "mrp": 250,
    "badge": "✨ Fresh Stock",
    "desc": "ART OF CREATIVITY CALLIGRAPHY BRUSHES",
    "image": "images/products/calligraphy-dual-tip-brush-pen-8867-1.webp",
    "photos": [
      "images/products/calligraphy-dual-tip-brush-pen-8867-1.webp",
      "images/products/calligraphy-dual-tip-brush-pen-8867-2.webp",
      "images/products/calligraphy-dual-tip-brush-pen-8867-3.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795621546025",
    "name": "NURSING FOUNDATION (2ND-EDITION)",
    "title": "NURSING FOUNDATION (2ND-EDITION)",
    "category": "academic",
    "classLevel": "",
    "author": "",
    "price": 1399,
    "mrp": 1450,
    "badge": "✨ Fresh Stock",
    "desc": "I&II 2nd-EDITION TEXTBOOK FOR NURSING FOUNDATION",
    "image": "images/products/nursing-foundation-2nd-edition-6025-1.webp",
    "photos": [
      "images/products/nursing-foundation-2nd-edition-6025-1.webp",
      "images/products/nursing-foundation-2nd-edition-6025-2.webp",
      "images/products/nursing-foundation-2nd-edition-6025-3.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795622012642",
    "name": "SCIENCE RAFERANCE FOR 1OTH JKBOSE",
    "title": "SCIENCE RAFERANCE FOR 1OTH JKBOSE",
    "category": "school-books",
    "classLevel": "10",
    "author": "",
    "price": 380,
    "mrp": 400,
    "badge": "🔥 Bestseller",
    "desc": "COMPLETE PHY,CH,BIO RAFERANCE FOR JKBOSE CLASS 10TH",
    "image": "images/products/science-raferance-for-1oth-jkbose-2642-1.webp",
    "photos": [
      "images/products/science-raferance-for-1oth-jkbose-2642-1.webp",
      "images/products/science-raferance-for-1oth-jkbose-2642-2.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795622121485",
    "name": "SCRAP BOOK",
    "title": "SCRAP BOOK",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 45,
    "mrp": 48,
    "badge": "✨ Fresh Stock",
    "desc": "CLASSMATE SMOOTH COLOURED SCRAP BOOK",
    "image": "images/products/scrap-book-1485-1.webp",
    "photos": [
      "images/products/scrap-book-1485-1.webp",
      "images/products/scrap-book-1485-2.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795622265907",
    "name": "BEST WISHES PAPER",
    "title": "BEST WISHES PAPER",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 39,
    "mrp": 39,
    "badge": "✨ Fresh Stock",
    "desc": "BEST WISHES PAPER SET OF 2 (RANDOM COLOUR)",
    "image": "images/products/best-wishes-paper-5907-1.webp",
    "photos": [
      "images/products/best-wishes-paper-5907-1.webp",
      "images/products/best-wishes-paper-5907-2.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795622400010",
    "name": "CALCULATOR PINK CT888C",
    "title": "CALCULATOR PINK CT888C",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 149,
    "mrp": 199,
    "badge": "✨ Fresh Stock",
    "desc": "1 CALCULATOR FOR MATHS PINK IN COLOUR",
    "image": "images/products/calculator-pink-ct888c-0010-1.webp",
    "photos": [
      "images/products/calculator-pink-ct888c-0010-1.webp",
      "images/products/calculator-pink-ct888c-0010-2.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795463077415",
    "name": "Customisable Scrapbook Collage Photo Frame (A4 / 8x12 Inch, Black Frame)",
    "title": "Customisable Scrapbook Collage Photo Frame (A4 / 8x12 Inch, Black Frame)",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 299,
    "mrp": 499,
    "badge": "✨ Custom Gift",
    "desc": "Customisable Scrapbook Collage Photo Frame (A4 / 8x12 Inch, Black Frame) - Turn your favourite memories into a personalised aesthetic keepsake.",
    "image": "images/products/customisable-scrapbook-collage-photo-frame-7415-1.webp",
    "photos": [
      "images/products/customisable-scrapbook-collage-photo-frame-7415-1.webp",
      "images/products/customisable-scrapbook-collage-photo-frame-7415-2.webp",
      "images/products/customisable-scrapbook-collage-photo-frame-7415-3.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "PRD-1795715155408",
    "isCombo": true,
    "name": "MEDICAL-11TH ALL-IN-ONE SESSION STARTER COMBO KIT + FREE DIGITAL LIGHTNING CALLIGRAPHY FRAME",
    "title": "MEDICAL-11TH ALL-IN-ONE SESSION STARTER COMBO KIT + FREE DIGITAL LIGHTNING CALLIGRAPHY FRAME",
    "category": "school-books",
    "classLevel": "11",
    "author": "",
    "price": 2419,
    "mrp": 3299,
    "badge": "✨ Combo Kit",
    "desc": "This combo pack contains:-\nClass 11th book (MEDICAL-BOOK-SET), Spiral-Copies(pack of 5), Diary, Stack of sticky notes, pens (4), Pencil, sharpener, eraser, Highlighter-Pack, Geometry, Long-Scale,",
    "image": "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/special-11th-all-in-one-combo-2999.webp?v=1795805652",
    "photos": [
      "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/special-11th-all-in-one-combo-2999.webp?v=1795805652"
    ],
    "paymentMode": "both",
    "deliveryMode": "free",
    "freeDelivery": true,
    "deliveryCharge": 0,
    "inStock": true
  },
  {
    "id": "PRD-1795717172378",
    "isCombo": true,
    "name": "SPECIAL 11TH (HUMANITIES) ALL-IN-ONE SESSION STARTER COMBO (BUNDLE) + Free Digital Calligraphy Customised Frame",
    "title": "SPECIAL 11TH (HUMANITIES) ALL-IN-ONE SESSION STARTER COMBO (BUNDLE) + Free Digital Calligraphy Customised Frame",
    "category": "school-books",
    "classLevel": "11",
    "author": "",
    "price": 2199,
    "mrp": 2499,
    "badge": "✨ Arts Combo",
    "desc": "This combo pack contains:-\nClass 12th book set, Spiral-Copies(pack of 5), Diary, Stack of sticky notes, pens (4), Pencil, sharpener, eraser, Highlighter-Pack...",
    "image": "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/Gemini_Generated_Image_m3jaupm3jaupm3ja.png?v=1796202204",
    "photos": [
      "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/Gemini_Generated_Image_m3jaupm3jaupm3ja.png?v=1796202204"
    ],
    "paymentMode": "both",
    "deliveryMode": "free",
    "freeDelivery": true,
    "deliveryCharge": 0,
    "inStock": true
  },
  {
    "id": "PRD-1795717801573",
    "isCombo": true,
    "name": "SPECIAL 12TH (HUMANITIES) ALL-IN-ONE SESSION STARTER COMBO (BUNDLE) + Free Digital Calligraphy Customised Frame",
    "title": "SPECIAL 12TH (HUMANITIES) ALL-IN-ONE SESSION STARTER COMBO (BUNDLE) + Free Digital Calligraphy Customised Frame",
    "category": "school-books",
    "classLevel": "12",
    "author": "",
    "price": 2429,
    "mrp": 2699,
    "badge": "✨ Combo Kit",
    "desc": "This combo pack contains:-\nClass 12th book set, Spiral-Copies(pack of 5), Diary, Stack of sticky notes, pens (4), Pencil, sharpener, eraser, Highlighter-Pack...",
    "image": "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/Gemini_Generated_Image_5j85kn5j85kn5j85_1.png?v=1796203576",
    "photos": [
      "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/Gemini_Generated_Image_5j85kn5j85kn5j85_1.png?v=1796203576"
    ],
    "paymentMode": "both",
    "deliveryMode": "free",
    "freeDelivery": true,
    "deliveryCharge": 0,
    "inStock": true
  },
  {
    "id": "PRD-1795719643222",
    "isCombo": true,
    "name": "MEDICAL 12TH ALL-IN-ONE SESSION STARTER COMBO (BUNDLE) + Free Digital Calligraphy Customised Frame",
    "title": "MEDICAL 12TH ALL-IN-ONE SESSION STARTER COMBO (BUNDLE) + Free Digital Calligraphy Customised Frame",
    "category": "school-books",
    "classLevel": "12",
    "author": "",
    "price": 2415,
    "mrp": 3299,
    "badge": "✨ Full Bundle",
    "desc": "This combo pack contains:-\nClass 12th book (MEDICAL-BOOK-SET), Spiral-Copies(pack of 5), Diary, Stack of sticky notes, pens (4), Pencil, sharpener, eraser, Highlighter-Pack, Geometry, Long-Scale,",
    "image": "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/Gemini_Generated_Image_43xcwh43xcwh43xc.png?v=1796205407",
    "photos": [
      "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/Gemini_Generated_Image_43xcwh43xcwh43xc.png?v=1796205407"
    ],
    "paymentMode": "both",
    "deliveryMode": "free",
    "freeDelivery": true,
    "deliveryCharge": 0,
    "inStock": true
  },
  {
    "id": "PRD-1795722354041",
    "isCombo": true,
    "name": "SPECIAL 10TH ALL-IN-ONE SESSION STARTER COMBO",
    "title": "SPECIAL 10TH ALL-IN-ONE SESSION STARTER COMBO",
    "category": "school-books",
    "classLevel": "10",
    "author": "",
    "price": 2799,
    "mrp": 3499,
    "badge": "✨ Combo Kit",
    "desc": "ALL SET OF SESSION STARTER FOR CLASS 10TH",
    "image": "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/special-10th-all-in-one-combo-3239.webp?v=1795805655",
    "photos": [
      "https://cdn.shopify.com/s/files/1/1083/7527/7649/files/special-10th-all-in-one-combo-3239.webp?v=1795805655"
    ],
    "paymentMode": "both",
    "deliveryMode": "free",
    "freeDelivery": true,
    "deliveryCharge": 0,
    "inStock": true
  },
  {
    "id": "JK-PRD-068",
    "name": "Atomic Habits",
    "title": "Atomic Habits",
    "category": "books",
    "classLevel": "",
    "author": "James Clear",
    "price": 249,
    "mrp": 499,
    "badge": "✨ Featured",
    "desc": "An easy and proven way to build good habits and break bad ones. The #1 self-discipline handbook for students and high achievers.",
    "image": "images/books/atomic-habits-1.webp",
    "photos": [
      "images/books/atomic-habits-1.webp",
      "images/books/atomic-habits-2.webp",
      "images/books/atomic-habits-3.webp",
      "images/books/atomic-habits-4.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-069",
    "name": "The Psychology of Money",
    "title": "The Psychology of Money",
    "category": "books",
    "classLevel": "",
    "author": "Morgan Housel",
    "price": 220,
    "mrp": 399,
    "badge": "Youth Favorite",
    "desc": "Timeless lessons on wealth, greed, and happiness. Crucial financial wisdom every young student should understand before college.",
    "image": "images/books/psychology-of-money-1.webp",
    "photos": [
      "images/books/psychology-of-money-1.webp",
      "images/books/psychology-of-money-2.webp",
      "images/books/psychology-of-money-3.webp",
      "images/books/psychology-of-money-4.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-070",
    "name": "Deep Work",
    "title": "Deep Work",
    "category": "books",
    "classLevel": "",
    "author": "Cal Newport",
    "price": 239,
    "mrp": 499,
    "badge": "Exam Prep Must-Have",
    "desc": "Rules for focused success in a distracted world. Master deep study concentration for NEET, JEE, and competitive exams.",
    "image": "images/books/deep-work-1.webp",
    "photos": [
      "images/books/deep-work-1.webp",
      "images/books/deep-work-2.webp",
      "images/books/deep-work-3.webp",
      "images/books/deep-work-4.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-071",
    "name": "The Alchemist",
    "title": "The Alchemist",
    "category": "books",
    "classLevel": "",
    "author": "Paulo Coelho",
    "price": 179,
    "mrp": 350,
    "badge": "Inspiring Classic",
    "desc": "A magical fable about following your dream. Beautiful, simple English prose that boosts reading fluency and vocabulary.",
    "image": "images/books/the-alchemist-1.webp",
    "photos": [
      "images/books/the-alchemist-1.webp",
      "images/books/the-alchemist-2.webp",
      "images/books/the-alchemist-3.webp",
      "images/books/the-alchemist-4.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-072",
    "name": "The Kite Runner",
    "title": "The Kite Runner",
    "category": "books",
    "classLevel": "",
    "author": "Khaled Hosseini",
    "price": 260,
    "mrp": 499,
    "badge": "Epic Masterpiece",
    "desc": "An unforgettable, heartbreaking story of the unlikely friendship between a wealthy boy and the son of his father's servant in Afghanistan.",
    "image": "images/books/the-kite-runner-1.webp",
    "photos": [
      "images/books/the-kite-runner-1.webp",
      "images/books/the-kite-runner-2.webp",
      "images/books/the-kite-runner-3.webp",
      "images/books/the-kite-runner-4.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-073",
    "name": "A Thousand Splendid Suns",
    "title": "A Thousand Splendid Suns",
    "category": "books",
    "classLevel": "",
    "author": "Khaled Hosseini",
    "price": 260,
    "mrp": 499,
    "badge": "Emotional Journey",
    "desc": "A breathtaking story of two women brought together by war and tragedy in Kabul. Unputdownable modern literature.",
    "image": "images/books/thousand-splendid-suns-1.webp",
    "photos": [
      "images/books/thousand-splendid-suns-1.webp",
      "images/books/thousand-splendid-suns-2.webp",
      "images/books/thousand-splendid-suns-3.webp",
      "images/books/thousand-splendid-suns-4.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-074",
    "name": "Secrets of Divine Love",
    "title": "Secrets of Divine Love",
    "category": "books",
    "classLevel": "",
    "author": "A. Helwa",
    "price": 299,
    "mrp": 599,
    "badge": "Spiritual Bestseller",
    "desc": "A heart-centered, practical guide to using the Quran and Islamic spirituality to awaken divine love, peace, and hope.",
    "image": "images/books/secrets-of-divine-love-1.webp",
    "photos": [
      "images/books/secrets-of-divine-love-1.webp",
      "images/books/secrets-of-divine-love-2.webp",
      "images/books/secrets-of-divine-love-3.webp",
      "images/books/secrets-of-divine-love-4.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-075",
    "name": "Reclaim Your Heart",
    "title": "Reclaim Your Heart",
    "category": "books",
    "classLevel": "",
    "author": "Yasmin Mogahed",
    "price": 250,
    "mrp": 450,
    "badge": "Mental Peace Guide",
    "desc": "Manual on freeing the heart from life's attachments, overcoming emotional pain, and staying mentally strong as a student.",
    "image": "images/books/reclaim-your-heart-1.webp",
    "photos": [
      "images/books/reclaim-your-heart-1.webp",
      "images/books/reclaim-your-heart-2.webp",
      "images/books/reclaim-your-heart-3.webp",
      "images/books/reclaim-your-heart-4.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-076",
    "name": "Wings of Fire",
    "title": "Wings of Fire",
    "category": "books",
    "classLevel": "",
    "author": "A.P.J. Abdul Kalam",
    "price": 199,
    "mrp": 395,
    "badge": "National Inspiration",
    "desc": "Inspiring autobiography of Dr. Kalam—from a humble boy in Rameswaram to leading India's space and missile programs.",
    "image": "images/books/wings-of-fire-1.webp",
    "photos": [
      "images/books/wings-of-fire-1.webp",
      "images/books/wings-of-fire-2.webp",
      "images/books/wings-of-fire-3.webp",
      "images/books/wings-of-fire-4.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-077",
    "name": "Lucent's General Knowledge",
    "title": "Lucent's General Knowledge",
    "category": "books",
    "classLevel": "",
    "author": "Lucent Publication",
    "price": 250,
    "mrp": 420,
    "badge": "Exam Rank Booster",
    "desc": "Essential handbook covering Indian History, Polity, Geography, Economy, and General Science. The Bible for JKSSB & SSC exams.",
    "image": "images/books/lucent-gk-1.webp",
    "photos": [
      "images/books/lucent-gk-1.webp",
      "images/books/lucent-gk-2.webp",
      "images/books/lucent-gk-3.webp",
      "images/books/lucent-gk-4.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-078",
    "name": "Wren & Martin English Grammar",
    "title": "Wren & Martin English Grammar",
    "category": "books",
    "classLevel": "",
    "author": "P.C. Wren & H. Martin",
    "price": 290,
    "mrp": 550,
    "badge": "Grammar Foundation",
    "desc": "High School English Grammar and Composition. Comprehensive rules, sentence structures, vocabulary, and writing techniques.",
    "image": "images/books/wren-martin-1.webp",
    "photos": [
      "images/books/wren-martin-1.webp",
      "images/books/wren-martin-2.webp",
      "images/books/wren-martin-3.webp",
      "images/books/wren-martin-4.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-079",
    "name": "Physical Education Master Notes",
    "title": "Physical Education Master Notes",
    "category": "academic",
    "classLevel": "",
    "author": "JK Study Hub Academic Faculty",
    "price": 249,
    "mrp": 499,
    "badge": "JKBOSE • Classes 11 & 12",
    "desc": "JKBOSE-aligned Physical Education theory and exam notes for Classes 11 and 12, with solved previous-year questions, practical-file guidance, sports rules, viva answers, and model answers.",
    "image": "images/products/physical-education-notes-cover.webp",
    "photos": [
      "images/products/physical-education-notes-cover.webp",
      "images/products/physical-education-notes-cover-white.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-080",
    "name": "Printed PYQs & Syllabus",
    "title": "Printed PYQs & Syllabus",
    "category": "notes",
    "classLevel": "",
    "author": "",
    "price": 49,
    "mrp": 99,
    "badge": "In Stock",
    "desc": "",
    "image": "images/products/printed-pyqs-syllabus.webp",
    "photos": [
      "images/products/printed-pyqs-syllabus.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-081",
    "name": "Instant Notes (Per Subject)",
    "title": "Instant Notes (Per Subject)",
    "category": "notes",
    "classLevel": "",
    "author": "",
    "price": 149,
    "mrp": 250,
    "badge": "In Stock",
    "desc": "",
    "image": "images/products/instant-notes.webp",
    "photos": [
      "images/products/instant-notes.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-082",
    "name": "Instant Notes",
    "title": "Instant Notes",
    "category": "notes",
    "classLevel": "",
    "author": "",
    "price": 149,
    "mrp": 250,
    "badge": "In Stock",
    "desc": "",
    "image": "images/products/instant-notes.webp",
    "photos": [
      "images/products/instant-notes.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-083",
    "isCombo": true,
    "name": "Exam Survival Kit",
    "title": "Exam Survival Kit",
    "category": "standard",
    "classLevel": "",
    "author": "",
    "price": 299,
    "mrp": 499,
    "badge": "In Stock",
    "desc": "",
    "image": "images/products/exam-survival-kit.webp",
    "photos": [
      "images/products/exam-survival-kit.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-084",
    "name": "Premium Spiral Copies (Set of 2)",
    "title": "Premium Spiral Copies (Set of 2)",
    "category": "standard",
    "classLevel": "",
    "author": "",
    "price": 149,
    "mrp": 250,
    "badge": "In Stock",
    "desc": "",
    "image": "images/products/premium-spiral-copies.webp",
    "photos": [
      "images/products/premium-spiral-copies.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-085",
    "name": "Geometry Box Pro",
    "title": "Geometry Box Pro",
    "category": "standard",
    "classLevel": "",
    "author": "",
    "price": 170,
    "mrp": 260,
    "badge": "In Stock",
    "desc": "",
    "image": "images/geometry-box.webp",
    "photos": [
      "images/geometry-box.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-086",
    "name": "The Holy Quran",
    "title": "The Holy Quran",
    "category": "standard",
    "classLevel": "",
    "author": "",
    "price": 200,
    "mrp": 300,
    "badge": "In Stock",
    "desc": "",
    "image": "images/quran.webp",
    "photos": [
      "images/quran.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-087",
    "name": "Beautiful Gift Diary",
    "title": "Beautiful Gift Diary",
    "category": "standard",
    "classLevel": "",
    "author": "",
    "price": 99,
    "mrp": 180,
    "badge": "In Stock",
    "desc": "",
    "image": "images/diary.webp",
    "photos": [
      "images/diary.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-088",
    "name": "Premium Pen Set",
    "title": "Premium Pen Set",
    "category": "standard",
    "classLevel": "",
    "author": "",
    "price": 99,
    "mrp": 180,
    "badge": "In Stock",
    "desc": "",
    "image": "images/products/premium-pen-set.webp",
    "photos": [
      "images/products/premium-pen-set.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-089",
    "name": "Desk Pen Stand",
    "title": "Desk Pen Stand",
    "category": "standard",
    "classLevel": "",
    "author": "",
    "price": 149,
    "mrp": 250,
    "badge": "In Stock",
    "desc": "",
    "image": "images/pen-stand.webp",
    "photos": [
      "images/pen-stand.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-090",
    "name": "Folding Study Table",
    "title": "Folding Study Table",
    "category": "standard",
    "classLevel": "",
    "author": "",
    "price": 490,
    "mrp": 799,
    "badge": "In Stock",
    "desc": "",
    "image": "images/study-table.webp",
    "photos": [
      "images/study-table.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-091",
    "name": "LED Study Table Lamp",
    "title": "LED Study Table Lamp",
    "category": "standard",
    "classLevel": "",
    "author": "",
    "price": 299,
    "mrp": 499,
    "badge": "In Stock",
    "desc": "",
    "image": "images/products/led-study-lamp.webp",
    "photos": [
      "images/products/led-study-lamp.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-092",
    "name": "Professional Form Filling",
    "title": "Professional Form Filling",
    "category": "form",
    "classLevel": "",
    "author": "",
    "price": 99,
    "mrp": 150,
    "badge": "In Stock",
    "desc": "",
    "image": "images/icon.svg",
    "photos": [
      "images/icon.svg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-093",
    "name": "Form Filling Service",
    "title": "Form Filling Service",
    "category": "form",
    "classLevel": "",
    "author": "",
    "price": 99,
    "mrp": 150,
    "badge": "In Stock",
    "desc": "",
    "image": "images/icon.svg",
    "photos": [
      "images/icon.svg"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-094",
    "isCombo": true,
    "name": "JKBOSE Class 10th Board Exam Master Kit (All 5 Subjects)",
    "title": "JKBOSE Class 10th Board Exam Master Kit (All 5 Subjects)",
    "category": "notes",
    "classLevel": "",
    "author": "",
    "price": 349,
    "mrp": 650,
    "badge": "In Stock",
    "desc": "",
    "image": "images/products/jkbose-class10-master-kit.webp",
    "photos": [
      "images/products/jkbose-class10-master-kit.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-095",
    "isCombo": true,
    "name": "JKBOSE Class 12th Board Exam Master Kit (PCB / PCM / Arts)",
    "title": "JKBOSE Class 12th Board Exam Master Kit (PCB / PCM / Arts)",
    "category": "notes",
    "classLevel": "",
    "author": "",
    "price": 399,
    "mrp": 799,
    "badge": "In Stock",
    "desc": "",
    "image": "images/products/jkbose-class12-master-kit.webp",
    "photos": [
      "images/products/jkbose-class12-master-kit.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-096",
    "name": "JKBOSE Board Solved Papers & Guide",
    "title": "JKBOSE Board Solved Papers & Guide",
    "category": "notes",
    "classLevel": "",
    "author": "",
    "price": 199,
    "mrp": 350,
    "badge": "In Stock",
    "desc": "",
    "image": "images/products/jkbose-solved-papers.webp",
    "photos": [
      "images/products/jkbose-solved-papers.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-097",
    "isCombo": true,
    "name": "Board Exam Stationery Combo",
    "title": "Board Exam Stationery Combo",
    "category": "stationery",
    "classLevel": "",
    "author": "",
    "price": 249,
    "mrp": 450,
    "badge": "In Stock",
    "desc": "",
    "image": "images/products/board-exam-stationery-combo.webp",
    "photos": [
      "images/products/board-exam-stationery-combo.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  },
  {
    "id": "JK-PRD-098",
    "name": "PDF Printing & Spiral Binding",
    "title": "PDF Printing & Spiral Binding",
    "category": "notes",
    "classLevel": "",
    "author": "",
    "price": 99,
    "mrp": 160,
    "badge": "In Stock",
    "desc": "",
    "image": "images/products/pdf-printing-spiral.webp",
    "photos": [
      "images/products/pdf-printing-spiral.webp"
    ],
    "paymentMode": "both",
    "deliveryMode": "standard",
    "freeDelivery": false,
    "deliveryCharge": null,
    "inStock": true
  }
];

  var frozenList = deepFreeze(RAW_CATALOG);
  var byId = Object.create(null);
  var byName = Object.create(null);
  var byNormName = Object.create(null);

  for (var i = 0; i < frozenList.length; i++) {
    var p = frozenList[i];
    if (p.id) byId[String(p.id)] = p;
    if (p.name) {
      byName[p.name] = p;
      byNormName[normalizeCatalogKey(p.name)] = p;
    }
  }

  function getFrozenProduct(idOrName) {
    if (!idOrName) return null;
    var key = String(idOrName).trim();
    if (byId[key]) return byId[key];
    if (byName[key]) return byName[key];
    var normKey = normalizeCatalogKey(key);
    return byNormName[normKey] || null;
  }

  var PRICE_OVERRIDE_STORAGE_KEY = "jk_price_overrides";

  function readStoredObject(key) {
    try {
      if (!globalScope.localStorage) return {};
      var raw = globalScope.localStorage.getItem(key);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
      if (globalScope.console && typeof globalScope.console.warn === "function") {
        globalScope.console.warn("[Catalog] Could not read stored price data:", key, error);
      }
      return {};
    }
  }

  function readCachedLivePriceOverrides() {
    var cached = readStoredObject("jk_live_price_overrides");
    globalScope.JK_LIVE_PRICE_OVERRIDES = {
      prices: cached.prices && typeof cached.prices === "object" ? cached.prices : {},
      mrps: cached.mrps && typeof cached.mrps === "object" ? cached.mrps : {}
    };
  }

  readCachedLivePriceOverrides();

  function validPrice(value) {
    var number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : null;
  }

  function getMappedPrice(map, keys, field, allowScalar) {
    if (!map || typeof map !== "object") return null;
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      if (!key || !Object.prototype.hasOwnProperty.call(map, key)) continue;
      var entry = map[key];
      var value = entry && typeof entry === "object" ? entry[field] : (allowScalar ? entry : null);
      var valid = validPrice(value);
      if (valid !== null) return valid;
    }
    return null;
  }

  function getProductPriceOverride(idOrName, field) {
    var input = String(idOrName || "").trim();
    var product = getFrozenProduct(input);
    var productId = String((product && product.id) || input);
    var keys = [productId, input, product && product.name, product && product.title].filter(Boolean);

    var localOverrides = readStoredObject(PRICE_OVERRIDE_STORAGE_KEY);
    var localValue = getMappedPrice(localOverrides, [productId], field, false);
    if (localValue !== null) return localValue;

    var legacyMap = readStoredObject(field === "price" ? "jk_custom_prices" : "jk_custom_mrps");
    var legacyValue = getMappedPrice(legacyMap, keys, field, true);
    if (legacyValue !== null) return legacyValue;

    var liveOverrides = globalScope.JK_LIVE_PRICE_OVERRIDES || {};
    var liveValue = getMappedPrice(liveOverrides[field === "price" ? "prices" : "mrps"], keys, field, true);
    if (liveValue !== null) return liveValue;

    var jsonOverrides = globalScope.JK_PRICE_JSON_OVERRIDES || {};
    var jsonValue = getMappedPrice(jsonOverrides[field === "price" ? "prices" : "mrps"], keys, field, true);
    return jsonValue;
  }

  function migrateLegacyPriceOverrides() {
    var legacyPrices = readStoredObject("jk_custom_prices");
    var legacyMrps = readStoredObject("jk_custom_mrps");
    var localOverrides = readStoredObject(PRICE_OVERRIDE_STORAGE_KEY);
    var changed = false;

    Object.keys(legacyPrices).concat(Object.keys(legacyMrps)).forEach(function (name) {
      var product = getFrozenProduct(name);
      if (!product || !product.id) return;
      var entry = localOverrides[product.id] && typeof localOverrides[product.id] === "object"
        ? Object.assign({}, localOverrides[product.id])
        : {};
      var price = validPrice(legacyPrices[name]);
      var mrp = validPrice(legacyMrps[name]);
      if (price !== null && validPrice(entry.price) === null) entry.price = price;
      if (mrp !== null && validPrice(entry.mrp) === null) entry.mrp = mrp;
      if (entry.price !== undefined || entry.mrp !== undefined) {
        localOverrides[product.id] = entry;
        changed = true;
      }
    });

    if (changed && globalScope.localStorage) {
      try {
        globalScope.localStorage.setItem(PRICE_OVERRIDE_STORAGE_KEY, JSON.stringify(localOverrides));
      } catch (error) {
        if (globalScope.console && typeof globalScope.console.error === "function") {
          globalScope.console.error("[Catalog] Could not migrate saved price overrides:", error);
        }
      }
    }
  }

  function setFrozenProductPriceOverride(productId, values) {
    var key = String(productId || "").trim();
    if (!key || !values || typeof values !== "object") {
      throw new Error("A product ID and price override object are required.");
    }
    if (!globalScope.localStorage) throw new Error("Local storage is unavailable.");

    var overrides = readStoredObject(PRICE_OVERRIDE_STORAGE_KEY);
    var current = overrides[key] && typeof overrides[key] === "object" ? Object.assign({}, overrides[key]) : {};
    ["price", "mrp"].forEach(function (field) {
      if (!Object.prototype.hasOwnProperty.call(values, field)) return;
      if (values[field] === null) {
        delete current[field];
        return;
      }
      var valid = validPrice(values[field]);
      if (valid === null) throw new Error("Price and MRP overrides must be positive numbers.");
      current[field] = valid;
    });

    if (!current.price && !current.mrp) {
      delete overrides[key];
    } else {
      current.updatedAt = Date.now();
      overrides[key] = current;
    }

    globalScope.localStorage.setItem(PRICE_OVERRIDE_STORAGE_KEY, JSON.stringify(overrides));
    if (typeof globalScope.CustomEvent === "function") {
      globalScope.dispatchEvent(new globalScope.CustomEvent("jk:price-overrides-updated"));
    }
    return overrides;
  }

  function clearFrozenProductPriceOverride(productId) {
    var key = String(productId || "").trim();
    if (!key || !globalScope.localStorage) return;
    var overrides = readStoredObject(PRICE_OVERRIDE_STORAGE_KEY);
    if (!Object.prototype.hasOwnProperty.call(overrides, key)) return;
    delete overrides[key];
    globalScope.localStorage.setItem(PRICE_OVERRIDE_STORAGE_KEY, JSON.stringify(overrides));
    if (typeof globalScope.CustomEvent === "function") {
      globalScope.dispatchEvent(new globalScope.CustomEvent("jk:price-overrides-updated"));
    }
  }

  function setPriceJsonOverrides(prices, mrps) {
    globalScope.JK_PRICE_JSON_OVERRIDES = {
      prices: prices && typeof prices === "object" ? prices : {},
      mrps: mrps && typeof mrps === "object" ? mrps : {}
    };
  }

  function setLivePriceOverrides(prices, mrps) {
    var liveOverrides = {
      prices: prices && typeof prices === "object" ? Object.assign({}, prices) : {},
      mrps: mrps && typeof mrps === "object" ? Object.assign({}, mrps) : {}
    };
    [liveOverrides.prices, liveOverrides.mrps].forEach(function (map) {
      Object.keys(map).forEach(function (key) {
        var product = getFrozenProduct(key);
        if (product && product.name && map[product.name] === undefined) {
          map[product.name] = map[key];
        }
      });
    });
    globalScope.JK_LIVE_PRICE_OVERRIDES = liveOverrides;
    if (!globalScope.localStorage) return;
    try {
      if (Object.keys(liveOverrides.prices).length || Object.keys(liveOverrides.mrps).length) {
        globalScope.localStorage.setItem("jk_live_price_overrides", JSON.stringify(liveOverrides));
      } else {
        globalScope.localStorage.removeItem("jk_live_price_overrides");
      }
    } catch (error) {
      if (globalScope.console && typeof globalScope.console.warn === "function") {
        globalScope.console.warn("[Catalog] Could not cache live price overrides:", error);
      }
    }
  }

  function getFrozenProductPriceOverrides() {
    return readStoredObject(PRICE_OVERRIDE_STORAGE_KEY);
  }

  function getFrozenProductPrice(idOrName, fallbackPrice) {
    var prod = getFrozenProduct(idOrName);
    var override = getProductPriceOverride(idOrName, "price");
    if (override !== null) return override;
    if (prod && typeof prod.price === "number" && !isNaN(prod.price)) {
      return prod.price;
    }
    var fb = Number(fallbackPrice);
    return isNaN(fb) ? 0 : fb;
  }

  function getFrozenProductMrp(idOrName, fallbackMrp) {
    var prod = getFrozenProduct(idOrName);
    var override = getProductPriceOverride(idOrName, "mrp");
    if (override !== null) return override;
    if (prod && typeof prod.mrp === "number" && !isNaN(prod.mrp)) {
      return prod.mrp;
    }
    var fb = Number(fallbackMrp);
    return isNaN(fb) ? 0 : fb;
  }

  function getEffectiveProduct(idOrName, fallbackProduct) {
    var supplied = idOrName && typeof idOrName === "object" ? idOrName : (fallbackProduct || {});
    var suppliedName = String(supplied.name || supplied.title || (typeof idOrName === "string" ? idOrName : "")).trim();
    var suppliedId = String(supplied.id || supplied.productId || (typeof idOrName === "string" ? idOrName : "")).trim();
    var frozen = getFrozenProduct(suppliedId || suppliedName);
    if (!frozen && suppliedName) frozen = getFrozenProduct(suppliedName);

    var product = Object.assign({}, frozen || {}, supplied);
    var lookupKey = String((frozen && frozen.id) || suppliedId || suppliedName);
    var fallbackPrice = Number(product.price) || 0;
    var priceOverride = getProductPriceOverride(lookupKey, "price");
    if (priceOverride === null && suppliedName && suppliedName !== lookupKey) {
      priceOverride = getProductPriceOverride(suppliedName, "price");
    }
    var mrpOverride = getProductPriceOverride(lookupKey, "mrp");
    if (mrpOverride === null && suppliedName && suppliedName !== lookupKey) {
      mrpOverride = getProductPriceOverride(suppliedName, "mrp");
    }
    var price = priceOverride !== null
      ? priceOverride
      : (frozen && typeof frozen.price === "number" ? frozen.price : fallbackPrice);
    var fallbackMrp = Number(product.mrp) || price;
    var mrp = mrpOverride !== null
      ? mrpOverride
      : (frozen && typeof frozen.mrp === "number" ? frozen.mrp : fallbackMrp);
    var discountPercent = mrp > price && price > 0
      ? Math.round(((mrp - price) / mrp) * 100)
      : 0;

    return Object.assign({}, product, {
      id: String((frozen && frozen.id) || supplied.id || supplied.productId || ""),
      name: suppliedName || product.name || product.title || "",
      title: suppliedName || product.title || product.name || "",
      price: price,
      mrp: mrp,
      discountPercent: discountPercent
    });
  }

  migrateLegacyPriceOverrides();

  Object.defineProperty(globalScope, "JK_FROZEN_CATALOG", {
    value: frozenList,
    writable: false,
    configurable: false
  });
  Object.defineProperty(globalScope, "JK_FROZEN_PRODUCTS_BY_ID", {
    value: Object.freeze(byId),
    writable: false,
    configurable: false
  });
  globalScope.getFrozenProduct = getFrozenProduct;
  globalScope.getFrozenProductPrice = getFrozenProductPrice;
  globalScope.getFrozenProductMrp = getFrozenProductMrp;
  globalScope.getEffectiveProduct = getEffectiveProduct;
  globalScope.getFrozenProductPriceOverrides = getFrozenProductPriceOverrides;
  globalScope.setFrozenProductPriceOverride = setFrozenProductPriceOverride;
  globalScope.clearFrozenProductPriceOverride = clearFrozenProductPriceOverride;
  globalScope.setPriceJsonOverrides = setPriceJsonOverrides;
  globalScope.setLivePriceOverrides = setLivePriceOverrides;
})(typeof window !== "undefined" ? window : globalThis);
