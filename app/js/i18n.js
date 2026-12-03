/* Utsah Gym Live App — i18n
 * window.I18N: t(key), setLang('mr'|'hi'|'en'), add(dict), fmtINR(paise), fmtDate(d), nextReceiptNo(list)
 * Default language: Marathi ('mr'). Persisted under localStorage key 'utsah-gym-lang'.
 * Rule: no user-facing strings are hard-coded in JS/HTML — everything goes through t().
 * Exception: language names, brand "Utsah Gym", URLs and receipt codes (UG-0001) stay as-is.
 * Marathi/Hindi strings use natural everyday language; English loanwords are in
 * Devanagari (जिम, ॲप, मेंबर, फी, डेमो, ट्रायल). No Latin script inside Marathi/Hindi
 * sentences except brand text and URLs.
 */
(function (global) {
  'use strict';

  var DICT = {
    appName: { mr: 'उत्साह जिम', hi: 'उत्साह जिम', en: 'Utsah Gym' },
    tagline: { mr: 'जिम व्यवस्थापन, सोप्या पद्धतीने', hi: 'जिम प्रबंधन, आसान तरीके से', en: 'Gym management, the simple way' },
    loading: { mr: 'लोड होत आहे…', hi: 'लोड हो रहा है…', en: 'Loading…' },
    save: { mr: 'जतन करा', hi: 'सहेजें', en: 'Save' },
    cancel: { mr: 'रद्द करा', hi: 'रद्द करें', en: 'Cancel' },
    back: { mr: 'मागे', hi: 'वापस', en: 'Back' },
    search: { mr: 'शोधा', hi: 'खोजें', en: 'Search' },
    add: { mr: 'जोडा', hi: 'जोड़ें', en: 'Add' },
    edit: { mr: 'बदला', hi: 'बदलें', en: 'Edit' },
    editMember: { mr: 'मेंबर बदला', hi: 'मेंबर बदलें', en: 'Edit member' },
    call: { mr: 'कॉल करा', hi: 'कॉल करें', en: 'Call' },
    whatsapp: { mr: 'व्हॉट्सॲप', hi: 'व्हाट्सएप', en: 'WhatsApp' },
    delete: { mr: 'काढा', hi: 'हटाएं', en: 'Delete' },
    close: { mr: 'बंद करा', hi: 'बंद करें', en: 'Close' },
    yes: { mr: 'होय', hi: 'हाँ', en: 'Yes' },
    no: { mr: 'नाही', hi: 'नहीं', en: 'No' },
    all: { mr: 'सगळे', hi: 'सभी', en: 'All' },
    today: { mr: 'आज', hi: 'आज', en: 'Today' },
    thisMonth: { mr: 'हा महिना', hi: 'यह महीना', en: 'This month' },
    view: { mr: 'पहा', hi: 'देखें', en: 'View' },
    download: { mr: 'डाउनलोड करा', hi: 'डाउनलोड करें', en: 'Download' },
    share: { mr: 'पाठवा', hi: 'भेजें', en: 'Share' },
    name: { mr: 'नाव', hi: 'नाम', en: 'Name' },
    mobile: { mr: 'मोबाईल', hi: 'मोबाइल', en: 'Mobile' },
    plan: { mr: 'प्लॅन', hi: 'प्लान', en: 'Plan' },
    status: { mr: 'स्थिती', hi: 'स्थिति', en: 'Status' },
    amount: { mr: 'रक्कम', hi: 'रकम', en: 'Amount' },
    date: { mr: 'तारीख', hi: 'तारीख', en: 'Date' },
    time: { mr: 'वेळ', hi: 'समय', en: 'Time' },
    notes: { mr: 'नोंद', hi: 'नोट', en: 'Notes' },
    goal: { mr: 'ध्येय', hi: 'लक्ष्य', en: 'Goal' },
    message: { mr: 'संदेश', hi: 'संदेश', en: 'Message' },
    photo: { mr: 'फोटो', hi: 'फोटो', en: 'Photo' },
    uploadPhoto: { mr: 'फोटो अपलोड करा', hi: 'फोटो अपलोड करें', en: 'Upload photo' },
    removePhoto: { mr: 'फोटो काढा', hi: 'फोटो हटाएं', en: 'Remove photo' },
    required: { mr: 'आवश्यक', hi: 'जरूरी', en: 'Required' },
    optional: { mr: 'ऐच्छिक', hi: 'वैकल्पिक', en: 'Optional' },
    success: { mr: 'झालं!', hi: 'हो गया!', en: 'Done!' },
    error: { mr: 'काहीतरी चुकलं. पुन्हा प्रयत्न करा.', hi: 'कुछ गलत हुआ। फिर से कोशिश करें।', en: 'Something went wrong. Please try again.' },
    confirm: { mr: 'खात्री आहे का?', hi: 'क्या आप निश्चित हैं?', en: 'Are you sure?' },
    fillRequired: { mr: 'कृपया आवश्यक माहिती भरा.', hi: 'कृपया जरूरी जानकारी भरें।', en: 'Please fill in the required fields.' },
    noData: { mr: 'अजून माहिती नाही.', hi: 'अभी कोई जानकारी नहीं है।', en: 'No data yet.' },
    retry: { mr: 'पुन्हा प्रयत्न करा', hi: 'फिर से कोशिश करें', en: 'Try again' },
    storeNotReady: { mr: 'डेटा अजून तयार होत आहे. थोड्या वेळाने पुन्हा प्रयत्न करा.', hi: 'डेटा अभी तैयार हो रहा है। थोड़ी देर में फिर कोशिश करें।', en: 'Data is still loading. Please try again in a moment.' },
    // Navigation
    navHome: { mr: 'होम', hi: 'होम', en: 'Home' },
    navMembers: { mr: 'मेंबर', hi: 'मेंबर', en: 'Members' },
    navFees: { mr: 'फी', hi: 'फीस', en: 'Fees' },
    navAttendance: { mr: 'हजेरी', hi: 'हाज़िरी', en: 'Attendance' },
    navMoney: { mr: 'पैसे', hi: 'पैसे', en: 'Money' },
    navWebsite: { mr: 'वेबसाइट', hi: 'वेबसाइट', en: 'Website' },
    navSettings: { mr: 'सेटिंग्ज', hi: 'सेटिंग्स', en: 'Settings' },
    navCrm: { mr: 'सीआरएम', hi: 'सीआरएम', en: 'CRM' },
    navGst: { mr: 'जीएसटी', hi: 'जीएसटी', en: 'GST' },
    navAdmin: { mr: 'ॲडमिन', hi: 'एडमिन', en: 'Admin' },
    // Login
    loginTitle: { mr: 'जिम मालक लॉगिन', hi: 'जिम मालिक लॉगिन', en: 'Gym owner login' },
    loginSubtitle: { mr: 'तुमच्या जिमचं ॲप उघडण्यासाठी लॉगिन करा.', hi: 'अपने जिम का ऐप खोलने के लिए लॉगिन करें।', en: 'Log in to open your gym app.' },
    email: { mr: 'ईमेल', hi: 'ईमेल', en: 'Email' },
    password: { mr: 'पासवर्ड', hi: 'पासवर्ड', en: 'Password' },
    signIn: { mr: 'लॉगिन करा', hi: 'लॉगिन करें', en: 'Log in' },
    signOut: { mr: 'लॉगआउट करा', hi: 'लॉगआउट करें', en: 'Log out' },
    tryDemo: { mr: 'डेमो बघा', hi: 'डेमो देखें', en: 'Try the demo' },
    demoNote: { mr: 'लॉगिन न करताही डेमो बघता येतो. डेमोमधील माहिती नमुना आहे, ती जतन होत नाही.', hi: 'बिना लॉगिन के भी डेमो देख सकते हैं। डेमो की जानकारी नमूना है, वह सहेजी नहीं जाती।', en: 'You can try the demo without logging in. Demo data is sample data and is not saved.' },
    invalidCreds: { mr: 'ईमेल किंवा पासवर्ड चुकीचा आहे.', hi: 'ईमेल या पासवर्ड गलत है।', en: 'Email or password is incorrect.' },
    // Demo banner
    demoBanner: { mr: 'डेमो मोड — नमुना माहिती आहे, काहीही जतन होत नाही.', hi: 'डेमो मोड — नमूना जानकारी है, कुछ भी सहेजा नहीं जाता।', en: 'Demo mode — sample data, nothing is saved.' },
    exitDemo: { mr: 'डेमोमधून बाहेर पडा', hi: 'डेमो से बाहर निकलें', en: 'Exit demo' },
    loadDemo: { mr: 'नमुना माहिती भरा', hi: 'नमूना जानकारी भरें', en: 'Load sample data' },
    clearDemo: { mr: 'नमुना माहिती काढा', hi: 'नमूना जानकारी हटाएं', en: 'Clear sample data' },
    // Read-only / trial
    readOnlyBanner: { mr: 'ट्रायल संपली आहे. फी घेणं बंद आहे.', hi: 'ट्रायल खत्म हो गई है। फीस लेना बंद है।', en: 'Trial has ended. Fee collection is blocked.' },
    trialEnds: { mr: 'ट्रायल संपते', hi: 'ट्रायल खत्म होती है', en: 'Trial ends' },
    trialDaysLeft: { mr: 'ट्रायलचे दिवस शिल्लक', hi: 'ट्रायल के दिन बाकी', en: 'Trial days left' },
    // Home
    homeTitle: { mr: 'आजचं चित्र', hi: 'आज की झलक', en: "Today at a glance" },
    welcomeGym: { mr: 'नमस्कार', hi: 'नमस्कार', en: 'Welcome' },
    quickActions: { mr: 'जलद कामं', hi: 'त्वरित काम', en: 'Quick actions' },
    qaCheckIn: { mr: 'हजेरी', hi: 'हाज़िरी', en: 'Check-in' },
    qaCollect: { mr: 'फी घ्या', hi: 'फीस लें', en: 'Collect fee' },
    qaRenew: { mr: 'प्लॅन वाढवा', hi: 'प्लान बढ़ाएं', en: 'Renew plan' },
    qaAddMember: { mr: 'मेंबर जोडा', hi: 'मेंबर जोड़ें', en: 'Add member' },
    todaysMoney: { mr: 'आजचे पैसे', hi: 'आज के पैसे', en: "Today's money" },
    collectedToday: { mr: 'आज जमा', hi: 'आज जमा', en: 'Collected today' },
    duesTotal: { mr: 'एकूण बाकी फी', hi: 'कुल बाकी फीस', en: 'Total dues' },
    insideNow: { mr: 'आत आहेत', hi: 'अंदर हैं', en: 'Inside now' },
    expiringWeek: { mr: 'या आठवड्यात संपणारे प्लॅन', hi: 'इस हफ्ते खत्म होने वाले प्लान', en: 'Plans expiring this week' },
    enquiriesToday: { mr: 'आजच्या चौकशा', hi: 'आज की पूछताछ', en: "Today's enquiries" },
    totalMembers: { mr: 'एकूण मेंबर', hi: 'कुल मेंबर', en: 'Total members' },
    activeMembers: { mr: 'सक्रिय मेंबर', hi: 'सक्रिय मेंबर', en: 'Active members' },
    attendanceToday: { mr: 'आजची हजेरी', hi: 'आज की हाज़िरी', en: "Today's attendance" },
    setupChecklist: { mr: 'सुरुवातीची यादी', hi: 'शुरुआत की सूची', en: 'Setup checklist' },
    setupProfile: { mr: 'जिमची माहिती भरा', hi: 'जिम की जानकारी भरें', en: 'Fill in your gym profile' },
    setupPlans: { mr: 'प्लॅन आणि किंमत ठरवा', hi: 'प्लान और कीमत तय करें', en: 'Set your plans and prices' },
    setupLogo: { mr: 'जिमचा लोगो लावा', hi: 'जिम का लोगो लगाएं', en: 'Add your gym logo' },
    setupReceipt: { mr: 'पावतीची रचना ठरवा', hi: 'रसीद का डिज़ाइन तय करें', en: 'Set up your receipt design' },
    setupDone: { mr: 'पूर्ण', hi: 'पूर्ण', en: 'Done' },
    // Members
    membersTitle: { mr: 'मेंबर', hi: 'मेंबर', en: 'Members' },
    searchMembers: { mr: 'नाव, मोबाईल किंवा मेंबर क्रमांक शोधा', hi: 'नाम, मोबाइल या मेंबर नंबर खोजें', en: 'Search by name, mobile or member number' },
    filterAll: { mr: 'सगळे', hi: 'सभी', en: 'All' },
    filterActive: { mr: 'सक्रिय', hi: 'सक्रिय', en: 'Active' },
    filterDue: { mr: 'फी बाकी', hi: 'फीस बाकी', en: 'Due' },
    filterExpired: { mr: 'संपलेले', hi: 'खत्म', en: 'Expired' },
    filterExpiring: { mr: 'संपत आलेले', hi: 'खत्म होने वाले', en: 'Expiring' },
    filterFrozen: { mr: 'थांबवलेले', hi: 'रोके हुए', en: 'Frozen' },
    addMember: { mr: 'मेंबर जोडा', hi: 'मेंबर जोड़ें', en: 'Add member' },
    memberNo: { mr: 'मेंबर क्रमांक', hi: 'मेंबर नंबर', en: 'Member number' },
    joinDate: { mr: 'जॉईन तारीख', hi: 'जॉइन तारीख', en: 'Join date' },
    validTill: { mr: 'वैध पर्यंत', hi: 'वैधता', en: 'Valid till' },
    batch: { mr: 'बॅच', hi: 'बैच', en: 'Batch' },
    feeStatus: { mr: 'फी स्थिती', hi: 'फीस स्थिति', en: 'Fee status' },
    frozen: { mr: 'थांबवलेला', hi: 'रोका हुआ', en: 'Frozen' },
    freeze: { mr: 'थांबवा', hi: 'रोकें', en: 'Freeze' },
    unfreeze: { mr: 'पुन्हा सुरू करा', hi: 'फिर से शुरू करें', en: 'Unfreeze' },
    renew: { mr: 'प्लॅन वाढवा', hi: 'प्लान बढ़ाएं', en: 'Renew' },
    profile: { mr: 'प्रोफाईल', hi: 'प्रोफ़ाइल', en: 'Profile' },
    idCard: { mr: 'ओळखपत्र', hi: 'पहचान पत्र', en: 'ID card' },
    idCardTitle: { mr: 'मेंबर ओळखपत्र', hi: 'मेंबर पहचान पत्र', en: 'Member ID card' },
    memberId: { mr: 'मेंबर आयडी', hi: 'मेंबर आईडी', en: 'Member ID' },
    noMembers: { mr: 'अजून एकही मेंबर नाही. पहिला मेंबर जोडा.', hi: 'अभी कोई मेंबर नहीं है। पहला मेंबर जोड़ें।', en: 'No members yet. Add your first member.' },
    freezeReason: { mr: 'थांबवण्याचं कारण', hi: 'रोकने का कारण', en: 'Reason for freezing' },
    frozenTill: { mr: 'थांबवलेलं पर्यंत', hi: 'रोका हुआ, कब तक', en: 'Frozen until' },
    memberSaved: { mr: 'मेंबर जतन झाला.', hi: 'मेंबर सहेजा गया।', en: 'Member saved.' },
    // Plans
    plansTitle: { mr: 'प्लॅन', hi: 'प्लान', en: 'Plans' },
    addPlan: { mr: 'प्लॅन जोडा', hi: 'प्लान जोड़ें', en: 'Add plan' },
    planName: { mr: 'प्लॅनचं नाव', hi: 'प्लान का नाम', en: 'Plan name' },
    price: { mr: 'किंमत', hi: 'कीमत', en: 'Price' },
    durationDays: { mr: 'मुदत (दिवस)', hi: 'अवधि (दिन)', en: 'Duration (days)' },
    perMonth: { mr: 'दर महिना', hi: 'प्रति महीना', en: 'per month' },
    planSaved: { mr: 'प्लॅन जतन झाला.', hi: 'प्लान सहेजा गया।', en: 'Plan saved.' },
    // Fees
    feesTitle: { mr: 'फी', hi: 'फीस', en: 'Fees' },
    collectFee: { mr: 'फी घ्या', hi: 'फीस लें', en: 'Collect fee' },
    selectMember: { mr: 'मेंबर निवडा', hi: 'मेंबर चुनें', en: 'Select member' },
    selectPlan: { mr: 'प्लॅन निवडा', hi: 'प्लान चुनें', en: 'Select plan' },
    discount: { mr: 'सवलत', hi: 'छूट', en: 'Discount' },
    discountReason: { mr: 'सवलतीचं कारण', hi: 'छूट का कारण', en: 'Discount reason' },
    discountFlat: { mr: 'रुपयांत', hi: 'रुपयों में', en: 'Flat (₹)' },
    discountPercent: { mr: 'टक्क्यांत', hi: 'प्रतिशत में', en: 'Percent (%)' },
    partPayment: { mr: 'अर्धवट भरणा', hi: 'आंशिक भुगतान', en: 'Part payment' },
    amountPaid: { mr: 'भरलेली रक्कम', hi: 'भुगतान की गई रकम', en: 'Amount paid' },
    balance: { mr: 'शिल्लक', hi: 'शेष', en: 'Balance' },
    mode: { mr: 'पैसे कसे दिले', hi: 'भुगतान का तरीका', en: 'Payment mode' },
    modeCash: { mr: 'रोख', hi: 'नकद', en: 'Cash' },
    modeUpi: { mr: 'यूपीआय', hi: 'यूपीआई', en: 'UPI' },
    modeCard: { mr: 'कार्ड', hi: 'कार्ड', en: 'Card' },
    modeBank: { mr: 'बँक ट्रान्सफर', hi: 'बैंक ट्रांसफर', en: 'Bank transfer' },
    modeCheque: { mr: 'चेक', hi: 'चेक', en: 'Cheque' },
    modeOther: { mr: 'इतर', hi: 'अन्य', en: 'Other' },
    receiptNo: { mr: 'पावती क्रमांक', hi: 'रसीद नंबर', en: 'Receipt no.' },
    receiptTitle: { mr: 'फी पावती', hi: 'फीस रसीद', en: 'Fee receipt' },
    downloadReceipt: { mr: 'पावती डाउनलोड करा', hi: 'रसीद डाउनलोड करें', en: 'Download receipt' },
    whatsappReceipt: { mr: 'पावती व्हॉट्सॲपवर पाठवा', hi: 'रसीद व्हाट्सएप पर भेजें', en: 'Send receipt on WhatsApp' },
    cancelReceipt: { mr: 'पावती रद्द करा', hi: 'रसीद रद्द करें', en: 'Cancel receipt' },
    cancelReason: { mr: 'रद्द करण्याचं कारण', hi: 'रद्द करने का कारण', en: 'Reason for cancellation' },
    receiptCancelled: { mr: 'पावती रद्द झाली.', hi: 'रसीद रद्द हो गई।', en: 'Receipt cancelled.' },
    paidList: { mr: 'जमा झालेली फी', hi: 'जमा हुई फीस', en: 'Payments received' },
    duesList: { mr: 'फी बाकी असलेले', hi: 'फीस बाकी वाले', en: 'Members with dues' },
    dueAmount: { mr: 'बाकी रक्कम', hi: 'बाकी रकम', en: 'Due amount' },
    payDue: { mr: 'बाकी भरा', hi: 'बाकी भरें', en: 'Pay pending due' },
    payDueTooMuch: { mr: 'रक्कम बाकीपेक्षा जास्त आहे.', hi: 'रकम बाकी से ज़्यादा है।', en: 'The amount is more than the pending due.' },
    settlesReceipt: { mr: 'ज्या पावतीची बाकी भरली', hi: 'जिस रसीद की बाकी भरी', en: 'Settles receipt' },
    totalCollected: { mr: 'एकूण जमा', hi: 'कुल जमा', en: 'Total collected' },
    feeCollected: { mr: 'फी जमा झाली.', hi: 'फीस जमा हो गई।', en: 'Fee collected.' },
    sendReminder: { mr: 'आठवण पाठवा', hi: 'याद दिलाएं', en: 'Send reminder' },
    reminderSent: { mr: 'आठवण पाठवली.', hi: 'याद दिलाई गई।', en: 'Reminder sent.' },
    pdfNote: { mr: 'नोंद: पावतीची पीडीएफ इंग्रजी अक्षरांत असते. मराठी किंवा हिंदी अक्षरं पीडीएफमध्ये दिसत नाहीत. व्हॉट्सॲपवरील पावती मात्र पूर्ण मराठी किंवा हिंदीत असते.', hi: 'नोट: रसीद की पीडीएफ अंग्रेज़ी अक्षरों में होती है। मराठी या हिंदी अक्षर पीडीएफ में नहीं दिखते। व्हाट्सएप वाली रसीद पूरी मराठी या हिंदी में होती है।', en: 'Note: the receipt PDF is in English letters. Marathi or Hindi letters do not appear inside the PDF. The WhatsApp receipt is in full Marathi or Hindi.' },
    thankYou: { mr: 'धन्यवाद!', hi: 'धन्यवाद!', en: 'Thank you!' },
    poweredBy: { mr: 'उत्साह जिम द्वारे', hi: 'उत्साह जिम द्वारा', en: 'Powered by Utsah Gym' }
  };

  var DICT2 = {
    // Attendance
    attendanceTitle: { mr: 'हजेरी', hi: 'हाज़िरी', en: 'Attendance' },
    scanQr: { mr: 'क्यूआर स्कॅन करा', hi: 'क्यूआर स्कैन करें', en: 'Scan QR' },
    enterNumber: { mr: 'मेंबर क्रमांक टाका', hi: 'मेंबर नंबर डालें', en: 'Enter member number' },
    enterMobile: { mr: 'मोबाईल क्रमांक टाका', hi: 'मोबाइल नंबर डालें', en: 'Enter mobile number' },
    searchName: { mr: 'नावाने शोधा', hi: 'नाम से खोजें', en: 'Search by name' },
    checkIn: { mr: 'आत या', hi: 'अंदर आएं', en: 'Check in' },
    checkOut: { mr: 'बाहेर जा', hi: 'बाहर जाएं', en: 'Check out' },
    checkOutAll: { mr: 'सगळ्यांना बाहेर करा', hi: 'सभी को बाहर करें', en: 'Check out all' },
    expiredWarning: { mr: 'या मेंबरचा प्लॅन संपला आहे.', hi: 'इस मेंबर का प्लान खत्म हो गया है।', en: "This member's plan has expired." },
    allowEntry: { mr: 'तरीही आत येऊ द्या', hi: 'फिर भी अंदर आने दें', en: 'Allow entry anyway' },
    refuseEntry: { mr: 'प्रवेश नाकारा', hi: 'प्रवेश मना करें', en: 'Refuse entry' },
    refuseReason: { mr: 'नाकारण्याचं कारण', hi: 'मना करने का कारण', en: 'Reason for refusal' },
    autoClosed: { mr: 'आपोआप बंद झालं', hi: 'अपने आप बंद हुआ', en: 'Auto-closed' },
    sessionsToday: { mr: 'आजच्या भेटी', hi: 'आज की मुलाकातें', en: "Today's visits" },
    noInside: { mr: 'सध्या कोणीही आत नाही.', hi: 'अभी कोई अंदर नहीं है।', en: 'Nobody is inside right now.' },
    cameraUnavailable: { mr: 'कॅमेरा उपलब्ध नाही. मेंबर क्रमांक टाकून हजेरी लावा.', hi: 'कैमरा उपलब्ध नहीं है। मेंबर नंबर डालकर हाज़िरी लगाएं।', en: 'Camera is not available. Mark attendance by entering the member number.' },
    cameraDenied: { mr: 'कॅमेराची परवानगी मिळाली नाही. मेंबर क्रमांक टाकून हजेरी लावा.', hi: 'कैमरे की अनुमति नहीं मिली। मेंबर नंबर डालकर हाज़िरी लगाएं।', en: 'Camera permission was not given. Mark attendance by entering the member number.' },
    openInChrome: { mr: 'क्रोममध्ये उघडा', hi: 'क्रोम में खोलें', en: 'Open in Chrome' },
    cameraChromeNote: { mr: 'कॅमेरा इथे चालत नाही. ॲप क्रोम ब्राउझरमध्ये उघडा — तिथे कॅमेरा चालेल.', hi: 'कैमरा यहाँ नहीं चलता। ऐप क्रोम ब्राउज़र में खोलें — वहाँ कैमरा चलेगा।', en: 'The camera does not work here. Open the app in the Chrome browser — the camera works there.' },
    scanHint: { mr: 'मेंबरचं ओळखपत्र कॅमेऱ्यासमोर धरा, किंवा क्रमांक टाका.', hi: 'मेंबर का पहचान पत्र कैमरे के सामने रखें, या नंबर डालें।', en: 'Hold the member ID card in front of the camera, or enter the number.' },
    checkedIn: { mr: 'हजेरी लागली.', hi: 'हाज़िरी लग गई।', en: 'Checked in.' },
    checkedOut: { mr: 'बाहेर जाण्याची नोंद झाली.', hi: 'बाहर जाने की नोट हो गई।', en: 'Checked out.' },
    checkInTime: { mr: 'आत येण्याची वेळ', hi: 'अंदर आने का समय', en: 'Check-in time' },
    checkOutTime: { mr: 'बाहेर जाण्याची वेळ', hi: 'बाहर जाने का समय', en: 'Check-out time' },
    memberNotFound: { mr: 'हा मेंबर सापडला नाही.', hi: 'यह मेंबर नहीं मिला।', en: 'Member not found.' },
    // Money
    moneyTitle: { mr: 'पैसे', hi: 'पैसे', en: 'Money' },
    cash: { mr: 'रोख', hi: 'नकद', en: 'Cash' },
    online: { mr: 'ऑनलाईन', hi: 'ऑनलाइन', en: 'Online' },
    net: { mr: 'निव्वळ', hi: 'शुद्ध', en: 'Net' },
    expenses: { mr: 'खर्च', hi: 'खर्च', en: 'Expenses' },
    addExpense: { mr: 'खर्च जोडा', hi: 'खर्च जोड़ें', en: 'Add expense' },
    expenseTitle: { mr: 'खर्चाचं नाव', hi: 'खर्च का नाम', en: 'Expense title' },
    expenseAmount: { mr: 'खर्चाची रक्कम', hi: 'खर्च की रकम', en: 'Expense amount' },
    category: { mr: 'प्रकार', hi: 'श्रेणी', en: 'Category' },
    summary: { mr: 'आढावा', hi: 'सारांश', en: 'Summary' },
    income: { mr: 'जमा', hi: 'आय', en: 'Income' },
    expenseSaved: { mr: 'खर्च जतन झाला.', hi: 'खर्च सहेजा गया।', en: 'Expense saved.' },
    noExpenses: { mr: 'अजून खर्च नाही.', hi: 'अभी कोई खर्च नहीं है।', en: 'No expenses yet.' },
    // Settings
    settingsTitle: { mr: 'सेटिंग्ज', hi: 'सेटिंग्स', en: 'Settings' },
    language: { mr: 'भाषा', hi: 'भाषा', en: 'Language' },
    gymProfile: { mr: 'जिमची माहिती', hi: 'जिम की जानकारी', en: 'Gym profile' },
    gymName: { mr: 'जिमचं नाव', hi: 'जिम का नाम', en: 'Gym name' },
    gymEmail: { mr: 'जिमचा ईमेल', hi: 'जिम का ईमेल', en: 'Gym email' },
    gymLogo: { mr: 'जिमचा लोगो', hi: 'जिम का लोगो', en: 'Gym logo' },
    logoTooLarge: { mr: 'फोटो खूप मोठा आहे. छोटा फोटो निवडा.', hi: 'फ़ोटो बहुत बड़ा है। छोटा फ़ोटो चुनें।', en: 'The photo is too large. Choose a smaller photo.' },
    closingTime: { mr: 'बंद होण्याची वेळ', hi: 'बंद होने का समय', en: 'Closing time' },
    expiringSoonDays: { mr: 'संपत आल्याची आठवण (दिवस आधी)', hi: 'खत्म होने की याद (कितने दिन पहले)', en: 'Expiring-soon reminder (days before)' },
    receiptDesign: { mr: 'पावतीची रचना', hi: 'रसीद का डिज़ाइन', en: 'Receipt design' },
    receiptLogo: { mr: 'पावतीवर लोगो दाखवा', hi: 'रसीद पर लोगो दिखाएं', en: 'Show logo on receipt' },
    receiptFooter: { mr: 'पावतीवरील शेवटची ओळ', hi: 'रसीद की आखिरी पंक्ति', en: 'Receipt footer line' },
    gstin: { mr: 'जीएसटीआयएन', hi: 'जीएसटीआईएन', en: 'GSTIN' },
    saveSettings: { mr: 'सेटिंग्ज जतन करा', hi: 'सेटिंग्स सहेजें', en: 'Save settings' },
    settingsSaved: { mr: 'सेटिंग्ज जतन झाल्या.', hi: 'सेटिंग्स सहेजी गईं।', en: 'Settings saved.' },
    contactEmail: { mr: 'संपर्क ईमेल', hi: 'संपर्क ईमेल', en: 'Contact email' },
    supportConsentTitle: { mr: 'माहिती पाहण्याची परवानगी', hi: 'जानकारी देखने की अनुमति', en: 'Data-view permission' },
    supportConsent: { mr: 'सुपर ॲडमिनला माझ्या जिमची माहिती पाहू द्या', hi: 'सुपर एडमिन को मेरे जिम की जानकारी देखने दें', en: 'Let the Super Admin view my gym data' },
    supportConsentHint: { mr: 'परवानगी दिली तरच सुपर ॲडमिन तुमच्या जिमचे मेंबर आणि फीचे तपशील पाहू शकतो. ही परवानगी तुम्ही कधीही काढून घेऊ शकता.', hi: 'अनुमति देने पर ही सुपर एडमिन आपके जिम के मेंबर और फी का विवरण देख सकता है। आप यह अनुमति कभी भी वापस ले सकते हैं।', en: 'Only with your permission can the Super Admin view your gym\u2019s member and fee details. You can withdraw this permission any time.' },
    supportConsentRequested: { mr: 'सुपर ॲडमिनने तुमची माहिती पाहण्याची विनंती केली आहे.', hi: 'सुपर एडमिन ने आपकी जानकारी देखने का अनुरोध किया है।', en: 'The Super Admin has requested to view your gym data.' },
    // Website
    websiteTitle: { mr: 'जिमची वेबसाइट', hi: 'जिम की वेबसाइट', en: 'Gym website' },
    websitePreview: { mr: 'पूर्वावलोकन', hi: 'पूर्वावलोकन', en: 'Preview' },
    themes: { mr: 'रचना निवडा', hi: 'डिज़ाइन चुनें', en: 'Choose a theme' },
    themeDark: { mr: 'गडद', hi: 'गहरा', en: 'Dark' },
    themeLight: { mr: 'उजळ', hi: 'हल्का', en: 'Light' },
    themeOrange: { mr: 'केशरी', hi: 'केसरी', en: 'Orange' },
    hero: { mr: 'मुख्य भाग', hi: 'मुख्य भाग', en: 'Hero section' },
    heroTitle: { mr: 'मुख्य शीर्षक', hi: 'मुख्य शीर्षक', en: 'Hero title' },
    heroText: { mr: 'मुख्य मजकूर', hi: 'मुख्य पाठ', en: 'Hero text' },
    offers: { mr: 'ऑफर', hi: 'ऑफर', en: 'Offers' },
    addOffer: { mr: 'ऑफर जोडा', hi: 'ऑफर जोड़ें', en: 'Add offer' },
    offerText: { mr: 'ऑफरचा मजकूर', hi: 'ऑफर का पाठ', en: 'Offer text' },
    gallery: { mr: 'फोटो गॅलरी', hi: 'फोटो गैलरी', en: 'Photo gallery' },
    addPhotoGallery: { mr: 'फोटो जोडा', hi: 'फोटो जोड़ें', en: 'Add photo' },
    trainers: { mr: 'प्रशिक्षक', hi: 'प्रशिक्षक', en: 'Trainers' },
    addTrainer: { mr: 'प्रशिक्षक जोडा', hi: 'प्रशिक्षक जोड़ें', en: 'Add trainer' },
    trainerName: { mr: 'प्रशिक्षकाचं नाव', hi: 'प्रशिक्षक का नाम', en: 'Trainer name' },
    speciality: { mr: 'विशेष', hi: 'विशेषता', en: 'Speciality' },
    timetable: { mr: 'आठवड्याचं वेळापत्रक', hi: 'हफ्ते की समय-सारणी', en: 'Weekly timetable' },
    reviews: { mr: 'मेंबरचे अभिप्राय', hi: 'मेंबर की समीक्षाएं', en: 'Member reviews' },
    approve: { mr: 'मान्यता द्या', hi: 'स्वीकृति दें', en: 'Approve' },
    approved: { mr: 'मान्य', hi: 'स्वीकृत', en: 'Approved' },
    pending: { mr: 'प्रलंबित', hi: 'लंबित', en: 'Pending' },
    seoTitle: { mr: 'गुगल शीर्षक', hi: 'गूगल शीर्षक', en: 'Google title (SEO)' },
    seoDesc: { mr: 'गुगल वर्णन', hi: 'गूगल विवरण', en: 'Google description (SEO)' },
    enquiryForm: { mr: 'चौकशी फॉर्म', hi: 'पूछताछ फॉर्म', en: 'Enquiry form' },
    enquirySaved: { mr: 'चौकशी जतन झाली. आम्ही लवकरच संपर्क करू.', hi: 'पूछताछ सहेजी गई। हम जल्द ही संपर्क करेंगे।', en: 'Enquiry saved. We will contact you soon.' },
    sendEnquiry: { mr: 'चौकशी पाठवा', hi: 'पूछताछ भेजें', en: 'Send enquiry' },
    maxOffers: { mr: 'जास्तीत जास्त ५ ऑफर दाखवता येतात.', hi: 'अधिकतम ५ ऑफर दिखाए जा सकते हैं।', en: 'At most 5 offers can be shown.' },
    maxPhotos: { mr: 'जास्तीत जास्त १५ फोटो दाखवता येतात.', hi: 'अधिकतम १५ फोटो दिखाए जा सकते हैं।', en: 'At most 15 photos can be shown.' },
    websiteSaved: { mr: 'वेबसाइट जतन झाली.', hi: 'वेबसाइट सहेजी गई।', en: 'Website saved.' },
    // Misc
    days: { mr: 'दिवस', hi: 'दिन', en: 'days' },
    month: { mr: 'महिना', hi: 'महीना', en: 'month' },
    months: { mr: 'महिने', hi: 'महीने', en: 'months' },
    year: { mr: 'वर्ष', hi: 'वर्ष', en: 'year' },
    active: { mr: 'सक्रिय', hi: 'सक्रिय', en: 'Active' },
    expired: { mr: 'संपलेला', hi: 'खत्म', en: 'Expired' },
    expiring: { mr: 'संपत आलेला', hi: 'खत्म होने वाला', en: 'Expiring' },
    due: { mr: 'बाकी', hi: 'बाकी', en: 'Due' },
    paid: { mr: 'भरले', hi: 'भुगतान हुआ', en: 'Paid' },
    unpaid: { mr: 'बाकी', hi: 'बाकी', en: 'Unpaid' },
    cancelled: { mr: 'रद्द', hi: 'रद्द', en: 'Cancelled' },
    followUp: { mr: 'पाठपुरावा', hi: 'फॉलो-अप', en: 'Follow-up' },
    newEnquiry: { mr: 'नवीन चौकशी', hi: 'नई पूछताछ', en: 'New enquiry' },
    qrFallbackNote: { mr: 'कॅमेरा स्कॅन उपलब्ध नसेल, तर मेंबर क्रमांक टाका — तेच मुख्य मार्ग आहे.', hi: 'कैमरा स्कैन उपलब्ध न हो, तो मेंबर नंबर डालें — वही मुख्य तरीका है।', en: 'If camera scan is unavailable, enter the member number — that is the main way in.' },
    screenMissing: { mr: 'हा भाग अजून तयार होत आहे.', hi: 'यह भाग अभी तैयार हो रहा है।', en: 'This section is still being built.' },
    demoGymName: { mr: 'पॉवर फिटनेस जिम', hi: 'पॉवर फिटनेस जिम', en: 'Power Fitness Gym' },
    linkGym: { mr: 'जिम जोडा', hi: 'जिम जोड़ें', en: 'Link your gym' },
    linkGymHint: { mr: 'तुमचं खातं अजून कोणत्याही जिमशी जोडलेलं नाही. जिमचा क्रमांक इथे टाका — तो क्रमांक तुम्हाला जिम तयार करणाऱ्या व्यक्तीकडून मिळेल.', hi: 'आपका खाता अभी किसी जिम से जुड़ा नहीं है। जिम का नंबर यहाँ डालें — वह नंबर आपको जिम बनाने वाले व्यक्ति से मिलेगा।', en: 'Your account is not linked to any gym yet. Enter your gym ID here — you get it from the person who created the gym.' },
    gymIdLabel: { mr: 'जिम क्रमांक', hi: 'जिम नंबर', en: 'Gym ID' },
    gymLinked: { mr: 'जिम जोडलं गेलं.', hi: 'जिम जुड़ गया।', en: 'Gym linked.' },
    noGymFound: { mr: 'जिम सापडलं नाही. क्रमांक तपासा.', hi: 'जिम नहीं मिला। नंबर जाँचें।', en: 'Gym not found. Please check the ID.' },
    planStartsOnPayment: { mr: 'प्लॅनची मुदत फी भरल्यावर सुरू होते.', hi: 'प्लान की अवधि फीस भरने पर शुरू होती है।', en: 'The plan validity starts when the fee is collected.' },
    autoClosedToday: { mr: 'बंद होण्याच्या वेळी उघड्या असलेल्या भेटी आपोआप बंद झाल्या.', hi: 'बंद होने के समय खुली मुलाकातें अपने आप बंद हो गईं।', en: 'Open visits were auto-closed at closing time.' },
    joiningFee: { mr: 'प्रवेश फी', hi: 'प्रवेश शुल्क', en: 'Joining fee' },
    planAmount: { mr: 'प्लॅनची रक्कम', hi: 'प्लान की रकम', en: 'Plan amount' },
    joiningFeeFirstOnly: { mr: 'फक्त पहिल्या पेमेंटमध्ये', hi: 'केवल पहले भुगतान में', en: 'first payment only' },
    // New gym (Super Admin panel) — 3 Dec 2026
    adminNewGym: { mr: 'नवीन जिम', hi: 'नई जिम', en: 'New gym' },
    adminNewGymTitle: { mr: 'नवीन जिम बनवा', hi: 'नई जिम बनाएँ', en: 'Create a new gym' },
    adminGymName: { mr: 'जिमचं नाव', hi: 'जिम का नाम', en: 'Gym name' },
    adminOwnerEmail: { mr: 'मालकाचा ईमेल', hi: 'मालिक का ईमेल', en: 'Owner email' },
    adminTempPassword: { mr: 'तात्पुरता पासवर्ड', hi: 'अस्थायी पासवर्ड', en: 'Temporary password' },
    adminShowPassword: { mr: 'पासवर्ड दाखवा', hi: 'पासवर्ड दिखाएँ', en: 'Show password' },
    adminHidePassword: { mr: 'पासवर्ड लपवा', hi: 'पासवर्ड छिपाएँ', en: 'Hide password' },
    adminCreateGym: { mr: 'जिम बनवा', hi: 'जिम बनाएँ', en: 'Create gym' },
    adminNewGymDone: { mr: 'नवीन जिम तयार झाली.', hi: 'नई जिम तैयार है।', en: 'New gym created.' },
    adminGymId: { mr: 'जिम आयडी', hi: 'जिम आईडी', en: 'Gym ID' },
    adminCopy: { mr: 'कॉपी करा', hi: 'कॉपी करें', en: 'Copy' },
    adminCopied: { mr: 'कॉपी झालं.', hi: 'कॉपी हो गया।', en: 'Copied.' },
    adminShareDetails: { mr: 'व्हॉट्सॲपवर पाठवायचे तपशील', hi: 'व्हाट्सएप पर भेजने के लिए विवरण', en: 'Details to share on WhatsApp' },
    adminErrGymName: { mr: 'जिमचं नाव टाका.', hi: 'जिम का नाम डालें।', en: 'Enter the gym name.' },
    adminErrEmail: { mr: 'बरोबर ईमेल टाका.', hi: 'सही ईमेल डालें।', en: 'Enter a valid email address.' },
    adminErrPassword: { mr: 'पासवर्ड किमान ६ अक्षरांचा हवा.', hi: 'पासवर्ड कम से कम ६ अक्षरों का हो।', en: 'Password must be at least 6 characters.' },
    adminCreateFailed: { mr: 'जिम बनवता आली नाही. पुन्हा प्रयत्न करा.', hi: 'जिम नहीं बनाई जा सकी। फिर से कोशिश करें।', en: 'Could not create the gym. Please try again.' },
    adminEmailInUse: { mr: 'हा ईमेल आधीच वापरला आहे.', hi: 'यह ईमेल पहले से इस्तेमाल हो रहा है।', en: 'This email is already in use.' },
    adminNoInternet: { mr: 'इंटरनेट नाही — पुन्हा प्रयत्न करा.', hi: 'इंटरनेट नहीं है — फिर से कोशिश करें।', en: 'No internet connection — please try again.' },
    adminShareIntro: { mr: 'नमस्कार! तुमची जिम Utsah Gym वर तयार आहे.', hi: 'नमस्कार! आपकी जिम Utsah Gym पर तैयार है।', en: 'Hello! Your gym is ready on Utsah Gym.' },
    adminShareApp: { mr: 'ॲप', hi: 'ऐप', en: 'App' },
    adminShareGymId: { mr: 'जिम आयडी', hi: 'जिम आईडी', en: 'Gym ID' },
    adminShareEmail: { mr: 'ईमेल', hi: 'ईमेल', en: 'Email' },
    adminSharePassword: { mr: 'तात्पुरता पासवर्ड', hi: 'अस्थायी पासवर्ड', en: 'Temporary password' },
    adminShareNote: { mr: 'पहिल्यांदा साइन इन केल्यावर पासवर्ड बदला.', hi: 'पहली बार साइन इन करने के बाद पासवर्ड बदलें।', en: 'Please change the password after your first sign-in.' },
    planNameShown: { mr: 'प्लॅनचं नाव', hi: 'प्लान का नाम', en: 'Plan name' },
    // Delete gym (Super Admin panel) — 3 Dec 2026. The confirm text says
    // plainly what happens — and what does NOT happen (the owner's Auth
    // account itself is not deleted; the client SDK cannot delete it).
    adminDeleteGym: { mr: 'जिम काढा', hi: 'जिम हटाएँ', en: 'Delete gym' },
    adminDeleteGymTitle: { mr: 'जिम काढून टाका', hi: 'जिम हटाएँ', en: 'Delete this gym' },
    adminDeleteGymNote: { mr: 'फक्त गरज असेल तरच वापरा — ही कृती परत घेता येत नाही.', hi: 'सिर्फ ज़रूरत होने पर ही इस्तेमाल करें — यह काम वापस नहीं लिया जा सकता।', en: 'Use only when needed — this cannot be undone.' },
    adminDeleteGymWarn1: { mr: 'ही जिम पॅनलमधून काढली जाईल.', hi: 'यह जिम पैनल से हटा दी जाएगी।', en: 'This gym will be removed from the panel.' },
    adminDeleteGymWarn2: { mr: 'तिचे मेंबर आणि फीची माहिती ॲपमध्ये दिसणार नाही.', hi: 'उसके मेंबर और फीस की जानकारी ऐप में नहीं दिखेगी।', en: 'Its members and fees data will no longer be visible in the app.' },
    adminDeleteGymWarn3: { mr: 'मालक साइन इन करू शकेल, पण त्याचं लॉगिन कोणतीही जिम उघडणार नाही.', hi: 'मालिक साइन इन कर सकेगा, पर उनका लॉगिन कोई जिम नहीं खोलेगा।', en: 'The owner will still be able to sign in, but the login will no longer open any gym.' },
    adminDeleteGymWarn4: { mr: 'मालकाचं खातं काढलं जाणार नाही — फक्त जिम पॅनलमधून काढली जाईल.', hi: 'मालिक का खाता नहीं हटाया जाएगा — सिर्फ जिम पैनल से हटाई जाएगी।', en: 'The owner account itself is not deleted — only the gym is removed from the panel.' },
    adminDeleteGymYes: { mr: 'हो, जिम काढा', hi: 'हाँ, जिम हटाएँ', en: 'Yes, delete the gym' },
    adminDeleteGymDone: { mr: 'जिम काढली.', hi: 'जिम हटा दी गई।', en: 'Gym deleted.' },
    adminDeleteGymFailed: { mr: 'जिम काढता आली नाही. पुन्हा प्रयत्न करा.', hi: 'जिम नहीं हटाई जा सकी। फिर से कोशिश करें।', en: 'Could not delete the gym. Please try again.' },
    // Trial-end payment flow (Super Admin panel) — 3 Dec 2026
    adminPayTitle: { mr: 'पेमेंट', hi: 'भुगतान', en: 'Payment' },
    adminPaidUntil: { mr: 'भरणा मुदत', hi: 'भुगतान अवधि', en: 'Paid until' },
    adminLastPayment: { mr: 'शेवटचं पेमेंट', hi: 'आखिरी भुगतान', en: 'Last payment' },
    adminPayCustomPrice: { mr: 'वेगळी मासिक किंमत (₹)', hi: 'अलग मासिक कीमत (₹)', en: 'Custom monthly price (₹)' },
    adminPayCustomHint: { mr: 'रिकामं ठेवलं तर प्लॅनची नेहमीची किंमत लागेल.', hi: 'खाली छोड़ें तो प्लान की सामान्य कीमत लगेगी।', en: 'Leave blank to use the plan’s standard price.' },
    adminPayAmount: { mr: 'रक्कम (₹)', hi: 'रकम (₹)', en: 'Amount (₹)' },
    adminPayMethod: { mr: 'पैसे कसे मिळाले', hi: 'भुगतान कैसे मिला', en: 'How was it paid' },
    adminPayUpi: { mr: 'यूपीआय', hi: 'यूपीआई', en: 'UPI' },
    adminPayBank: { mr: 'बँक ट्रान्सफर', hi: 'बैंक ट्रांसफर', en: 'Bank transfer' },
    adminPayReference: { mr: 'संदर्भ / व्यवहार नोंद', hi: 'संदर्भ / लेन-देन नोट', en: 'Reference / transaction note' },
    adminPayDate: { mr: 'पैसे मिळाल्याची तारीख', hi: 'भुगतान मिलने की तारीख', en: 'Payment date' },
    adminMarkPaid: { mr: 'पैसे मिळाले म्हणून नोंदवा', hi: 'भुगतान मिला दर्ज करें', en: 'Mark paid' },
    adminPayDone: { mr: 'पेमेंट नोंदवलं.', hi: 'भुगतान दर्ज किया गया।', en: 'Payment recorded.' },
    adminPayInvalidAmount: { mr: 'बरोबर रक्कम टाका.', hi: 'सही रकम डालें।', en: 'Enter a valid amount.' },
    adminPayInvalidPrice: { mr: 'वेगळी किंमत बरोबर टाका.', hi: 'अलग कीमत सही डालें।', en: 'Enter a valid custom price.' },
    adminPayDetails: { mr: 'पेमेंटचे तपशील', hi: 'भुगतान के विवरण', en: 'Payment details' },
    adminPayDetailsNote: { mr: 'हे तपशील जिमला पाठवायच्या संदेशात येतील.', hi: 'ये विवरण जिम को भेजे जाने वाले संदेश में आएँगे।', en: 'These details appear in the message sent to gyms.' },
    adminPayeeName: { mr: 'पैसे मिळवणाऱ्याचं नाव', hi: 'पैसे पाने वाले का नाम', en: 'Payee name' },
    adminUpiId: { mr: 'यूपीआय आयडी', hi: 'यूपीआई आईडी', en: 'UPI ID' },
    adminBankAccountName: { mr: 'बँक खातेदाराचं नाव', hi: 'बैंक खाताधारक का नाम', en: 'Bank account name' },
    adminBankAccountNumber: { mr: 'बँक खाते क्रमांक', hi: 'बैंक खाता संख्या', en: 'Bank account number' },
    adminBankIfsc: { mr: 'आयएफएससी', hi: 'आईएफएससी', en: 'IFSC' },
    adminPayDetailsSaved: { mr: 'पेमेंटचे तपशील जतन झाले.', hi: 'भुगतान के विवरण सहेजे गए।', en: 'Payment details saved.' },
    adminPayDetailsNeedOne: { mr: 'यूपीआय आयडी किंवा बँक खाते क्रमांक — एक तरी टाका.', hi: 'यूपीआई आईडी या बैंक खाता संख्या — कम से कम एक डालें।', en: 'Enter a UPI ID or a bank account number.' },
    adminPayMsgTitle: { mr: 'ट्रायल संपण्याआधीचा संदेश', hi: 'ट्रायल खत्म होने से पहले का संदेश', en: 'Pre-trial-end message' },
    adminPayMsgIntro: { mr: 'नमस्कार! तुमच्या जिमची Utsah Gym फी भरण्याची वेळ आली आहे.', hi: 'नमस्कार! आपकी जिम की Utsah Gym फीस भरने का समय आ गया है।', en: 'Hello! It is time to pay your gym’s Utsah Gym fee.' },
    adminPayMsgDue: { mr: 'शेवटची तारीख', hi: 'आखिरी तारीख', en: 'Due date' },
    adminPayMsgBank: { mr: 'बँक खाते', hi: 'बैंक खाता', en: 'Bank account' },
    adminPayMsgContact: { mr: 'पैसे भरण्यासाठी संपर्क करा', hi: 'भुगतान के लिए संपर्क करें', en: 'To pay, contact' },
    adminPayMsgNote: { mr: 'पैसे भरल्यावर तुमची जिम पुन्हा सुरू होईल.', hi: 'भुगतान के बाद आपकी जिम फिर शुरू हो जाएगी।', en: 'Your gym will restart once the payment is made.' },
    adminPinLocked: { mr: '५ वेळा चुकीचा पिन — पिन १५ मिनिटांसाठी बंद आहे.', hi: '५ बार गलत पिन — पिन १५ मिनट के लिए बंद है।', en: 'Wrong PIN 5 times — the PIN is locked for 15 minutes.' },
    adminPinLockedUntil: { mr: 'पुन्हा प्रयत्न करा', hi: 'फिर से कोशिश करें', en: 'Try again after' },
    readOnlyBannerDue: { mr: 'देय रक्कम', hi: 'देय राशि', en: 'Amount due' },
    readOnlyBannerContact: { mr: 'पैसे भरण्यासाठी Utsah Gym ला संपर्क करा', hi: 'भुगतान के लिए Utsah Gym से संपर्क करें', en: 'To pay, contact Utsah Gym at' },
    // Paid grace window (7 days past paidUntil): warning banner, app still works.
    graceBanner: { mr: 'पैसे भरण्याची मुदत संपली आहे. सवलत कालावधी सुरू आहे — ॲप अजून वापरता येईल.', hi: 'भुगतान की अवधि समाप्त हो गई है। छूट अवधि चल रही है — ऐप अभी भी इस्तेमाल किया जा सकता है।', en: 'Your payment is overdue. The grace period is running — the app still works.' },
    graceBannerDays: { mr: 'सवलतीचे उरलेले दिवस', hi: 'छूट के बचे दिन', en: 'Grace days left' }
  };

  var DICT3 = {
    // Round 2 — nav
    navStaff: { mr: 'स्टाफ', hi: 'स्टाफ', en: 'Staff' },
    navActivity: { mr: 'कामाची नोंद', hi: 'गतिविधि', en: 'Activity' },
    // Round 2 — member form and profile
    gender: { mr: 'लिंग', hi: 'लिंग', en: 'Gender' },
    genderMale: { mr: 'पुरुष', hi: 'पुरुष', en: 'Male' },
    genderFemale: { mr: 'स्त्री', hi: 'महिला', en: 'Female' },
    genderOther: { mr: 'इतर', hi: 'अन्य', en: 'Other' },
    dob: { mr: 'जन्मतारीख', hi: 'जन्मतिथि', en: 'Date of birth' },
    address: { mr: 'पत्ता', hi: 'पता', en: 'Address' },
    emergencyContact: { mr: 'आपत्कालीन संपर्क', hi: 'आपातकालीन संपर्क', en: 'Emergency contact' },
    emergencyContactName: { mr: 'संपर्काचं नाव', hi: 'संपर्क का नाम', en: 'Contact name' },
    emergencyContactNumber: { mr: 'संपर्काचा नंबर', hi: 'संपर्क नंबर', en: 'Contact number' },
    healthNotes: { mr: 'आरोग्य नोंद', hi: 'स्वास्थ्य नोट', en: 'Health notes' },
    assignedTrainer: { mr: 'नेमलेला ट्रेनर', hi: 'सौंपा गया ट्रेनर', en: 'Assigned trainer' },
    noTrainer: { mr: 'ट्रेनर नेमलेला नाही', hi: 'कोई ट्रेनर नहीं सौंपा गया', en: 'No trainer assigned' },
    source: { mr: 'स्रोत', hi: 'स्रोत', en: 'Source' },
    sourceWalkin: { mr: 'थेट आले', hi: 'सीधे आए', en: 'Walk-in' },
    sourceInstagram: { mr: 'इन्स्टाग्राम', hi: 'इंस्टाग्राम', en: 'Instagram' },
    sourceFacebook: { mr: 'फेसबुक', hi: 'फेसबुक', en: 'Facebook' },
    sourceGoogle: { mr: 'गुगल', hi: 'गूगल', en: 'Google' },
    sourceReferral: { mr: 'ओळखीने', hi: 'परिचय से', en: 'Referral' },
    sourcePoster: { mr: 'पोस्टर', hi: 'पोस्टर', en: 'Poster' },
    sourceWebsite: { mr: 'वेबसाइट', hi: 'वेबसाइट', en: 'Website' },
    sourceQr: { mr: 'क्यूआर', hi: 'क्यूआर', en: 'QR' },
    sourceOther: { mr: 'इतर', hi: 'अन्य', en: 'Other' },
    sourceImport: { mr: 'आयात', hi: 'आयात', en: 'Import' },
    // Round 2 — attendance calendar
    attCalendar: { mr: 'हजेरी दिनदर्शिका', hi: 'हाज़िरी कैलेंडर', en: 'Attendance calendar' },
    attDaysPresent: { mr: 'या महिन्यात उपस्थित दिवस', hi: 'इस महीने उपस्थित दिन', en: 'Days present this month' },
    attPrevMonth: { mr: 'मागील महिना', hi: 'पिछला महीना', en: 'Previous month' },
    attNextMonth: { mr: 'पुढील महिना', hi: 'अगला महीना', en: 'Next month' },
    attNoRecord: { mr: 'या महिन्यात हजेरी नाही', hi: 'इस महीने कोई हाज़िरी नहीं', en: 'No attendance this month' },
    wdSun: { mr: 'र', hi: 'र', en: 'S' },
    wdMon: { mr: 'सो', hi: 'सो', en: 'M' },
    wdTue: { mr: 'मं', hi: 'मं', en: 'T' },
    wdWed: { mr: 'बु', hi: 'बु', en: 'W' },
    wdThu: { mr: 'गु', hi: 'गु', en: 'T' },
    wdFri: { mr: 'शु', hi: 'शु', en: 'F' },
    wdSat: { mr: 'श', hi: 'श', en: 'S' },
    // Round 2 — staff
    staffTitle: { mr: 'स्टाफ', hi: 'स्टाफ', en: 'Staff' },
    addStaff: { mr: 'स्टाफ जोडा', hi: 'स्टाफ जोड़ें', en: 'Add staff' },
    editStaff: { mr: 'स्टाफ बदला', hi: 'स्टाफ बदलें', en: 'Edit staff' },
    staffSaved: { mr: 'स्टाफ जतन झाला.', hi: 'स्टाफ सहेजा गया।', en: 'Staff saved.' },
    staffRole: { mr: 'भूमिका', hi: 'भूमिका', en: 'Role' },
    roleTrainer: { mr: 'ट्रेनर', hi: 'ट्रेनर', en: 'Trainer' },
    roleReceptionist: { mr: 'रिसेप्शनिस्ट', hi: 'रिसेप्शनिस्ट', en: 'Receptionist' },
    roleManager: { mr: 'मॅनेजर', hi: 'मैनेजर', en: 'Manager' },
    staffActive: { mr: 'सक्रिय आहे', hi: 'सक्रिय है', en: 'Active' },
    staffInactive: { mr: 'निष्क्रिय', hi: 'निष्क्रिय', en: 'Inactive' },
    staffPermissions: { mr: 'परवानग्या', hi: 'अनुमतियाँ', en: 'Permissions' },
    permGroupMembers: { mr: 'मेंबर', hi: 'मेंबर', en: 'Members' },
    permGroupDaily: { mr: 'दैनंदिन काम', hi: 'दैनिक कार्य', en: 'Daily work' },
    permGroupPlans: { mr: 'प्लॅन', hi: 'प्लान', en: 'Plans' },
    permGroupReports: { mr: 'अहवाल आणि पैसे', hi: 'रिपोर्ट और पैसे', en: 'Reports and money' },
    permGroupSetup: { mr: 'सेटअप', hi: 'सेटअप', en: 'Setup' },
    permMembersView: { mr: 'मेंबर पाहा', hi: 'मेंबर देखें', en: 'View members' },
    permMembersAdd: { mr: 'मेंबर जोडा', hi: 'मेंबर जोड़ें', en: 'Add members' },
    permMembersEdit: { mr: 'मेंबर बदला', hi: 'मेंबर बदलें', en: 'Edit members' },
    permMembersDelete: { mr: 'मेंबर काढा', hi: 'मेंबर हटाएं', en: 'Delete members' },
    permMembersContact: { mr: 'संपर्क माहिती पाहा', hi: 'संपर्क जानकारी देखें', en: 'See contact details' },
    permDailyAttendance: { mr: 'हजेरी घ्या', hi: 'हाज़िरी लें', en: 'Take attendance' },
    permDailyFees: { mr: 'फी घ्या', hi: 'फीस लें', en: 'Collect fees' },
    permDailyShop: { mr: 'दुकान विक्री', hi: 'दुकान बिक्री', en: 'Shop sales' },
    permDailyBookings: { mr: 'बुकिंग', hi: 'बुकिंग', en: 'Bookings' },
    permPlansView: { mr: 'प्लॅन पाहा', hi: 'प्लान देखें', en: 'View plans' },
    permPlansEdit: { mr: 'प्लॅन बदला', hi: 'प्लान बदलें', en: 'Edit plans' },
    permReportsView: { mr: 'अहवाल पाहा', hi: 'रिपोर्ट देखें', en: 'View reports' },
    permMoneyIncome: { mr: 'उत्पन्न पाहा', hi: 'आय देखें', en: 'View income' },
    permMoneyExpenses: { mr: 'खर्च पाहा', hi: 'खर्च देखें', en: 'View expenses' },
    permSetupBranches: { mr: 'शाखा', hi: 'शाखाएँ', en: 'Branch setup' },
    permSetupPlans: { mr: 'प्लॅन सेटअप', hi: 'प्लान सेटअप', en: 'Plan setup' },
    permSetupStaff: { mr: 'स्टाफ सेटअप', hi: 'स्टाफ सेटअप', en: 'Staff setup' },
    permSetupMessages: { mr: 'संदेश सेटअप', hi: 'संदेश सेटअप', en: 'Message setup' },
    noStaff: { mr: 'अजून स्टाफ नाही.', hi: 'अभी कोई स्टाफ नहीं है।', en: 'No staff yet.' },
    permissionSaved: { mr: 'परवानगी बदलली.', hi: 'अनुमति बदल गई।', en: 'Permission updated.' },
    // Round 2 — CSV import
    importTitle: { mr: 'मेंबर आयात करा', hi: 'मेंबर आयात करें', en: 'Import members' },
    importSample: { mr: 'नमुना फाईल डाउनलोड करा', hi: 'नमूना फ़ाइल डाउनलोड करें', en: 'Download sample file' },
    importPick: { mr: 'फाईल निवडा', hi: 'फ़ाइल चुनें', en: 'Choose a file' },
    importPreview: { mr: 'तपासणी', hi: 'पूर्वावलोकन', en: 'Preview' },
    importRun: { mr: 'आयात करा', hi: 'आयात करें', en: 'Import' },
    importDone: { mr: 'आयात पूर्ण झाली.', hi: 'आयात पूरी हुई।', en: 'Import complete.' },
    importValid: { mr: 'बरोबर', hi: 'सही', en: 'Valid' },
    importSkipped: { mr: 'वगळले', hi: 'छोड़े गए', en: 'Skipped' },
    importReasonMissing: { mr: 'नाव किंवा मोबाईल नाही', hi: 'नाम या मोबाइल नहीं है', en: 'Missing name or mobile' },
    importReasonDupMember: { mr: 'हा मोबाईल आधीच मेंबर आहे', hi: 'यह मोबाइल पहले से मेंबर है', en: 'Mobile already a member' },
    importReasonDupFile: { mr: 'फाईलमध्ये दोनदा', hi: 'फ़ाइल में दो बार', en: 'Duplicate in this file' },
    importNoRows: { mr: 'फाईलमध्ये एकही ओळ नाही.', hi: 'फ़ाइल में कोई पंक्ति नहीं है।', en: 'No rows in the file.' },
    importInvalid: { mr: 'फाईल वाचता आली नाही.', hi: 'फ़ाइल पढ़ी नहीं जा सकी।', en: 'Could not read the file.' },
    importImported: { mr: 'आयात केले', hi: 'आयात किए गए', en: 'Imported' },
    importErrors: { mr: 'चुका', hi: 'त्रुटियाँ', en: 'Errors' },
    importFileRequired: { mr: 'आधी फाईल निवडा.', hi: 'पहले फ़ाइल चुनें।', en: 'Choose a file first.' },
    // Round 2 — activity log and WhatsApp sent log
    activityTitle: { mr: 'कामाची नोंद', hi: 'गतिविधि लॉग', en: 'Activity log' },
    activitySearch: { mr: 'नोंदीत शोधा', hi: 'लॉग में खोजें', en: 'Search the log' },
    activitySection: { mr: 'विभाग', hi: 'विभाग', en: 'Section' },
    activityAllSections: { mr: 'सगळे विभाग', hi: 'सभी विभाग', en: 'All sections' },
    activityNoEntries: { mr: 'अजून नोंदी नाहीत.', hi: 'अभी कोई प्रविष्टि नहीं है।', en: 'No entries yet.' },
    waSentTitle: { mr: 'व्हॉट्सॲपवर पाठवलेले संदेश', hi: 'व्हाट्सएप पर भेजे गए संदेश', en: 'WhatsApp messages sent' },
    waSentNone: { mr: 'अजून कोणताही संदेश पाठवलेला नाही.', hi: 'अभी कोई संदेश नहीं भेजा गया है।', en: 'No messages sent yet.' },
    waSentType: { mr: 'प्रकार', hi: 'प्रकार', en: 'Type' },
    // Round 2 — theme
    themeTitle: { mr: 'दिसणं', hi: 'दिखावट', en: 'Appearance' },
    // Round 2 — daily summary and month target
    dailySummary: { mr: 'आजचा सारांश', hi: 'आज का सारांश', en: "Today's summary" },
    newMembersToday: { mr: 'आजचे नवे मेंबर', hi: 'आज के नए मेंबर', en: 'New members today' },
    expensesToday: { mr: 'आजचा खर्च', hi: 'आज का खर्च', en: "Today's expenses" },
    monthTarget: { mr: 'महिन्याचं लक्ष्य', hi: 'महीने का लक्ष्य', en: 'Monthly target' },
    monthTargetHint: { mr: 'सेटिंग्जमध्ये महिन्याचं जमा लक्ष्य ठरवा.', hi: 'सेटिंग्स में महीने का संग्रह लक्ष्य तय करें।', en: 'Set a monthly collection target in Settings.' },
    monthCollected: { mr: 'या महिन्यात जमा', hi: 'इस महीने संग्रह', en: 'Collected this month' },
    targetReached: { mr: 'लक्ष्य गाठलं!', hi: 'लक्ष्य पूरा हुआ!', en: 'Target reached!' },
    // Round 2 — plan form
    includesPT: { mr: 'पर्सनल ट्रेनिंग समाविष्ट', hi: 'पर्सनल ट्रेनिंग शामिल', en: 'Includes personal training' },
    planDescription: { mr: 'वर्णन', hi: 'विवरण', en: 'Description' },
    planActive: { mr: 'सक्रिय प्लॅन', hi: 'सक्रिय प्लान', en: 'Active plan' },
    planArchived: { mr: 'संग्रहित', hi: 'संग्रहीत', en: 'Archived' },
    // Round 2 — expense bill photo
    billPhoto: { mr: 'बिलाचा फोटो', hi: 'बिल की फोटो', en: 'Bill photo' },
    photoTooLarge: { mr: 'फोटो खूप मोठा आहे — लहान फोटो निवडा.', hi: 'फोटो बहुत बड़ा है — छोटी फोटो चुनें।', en: 'Photo is too large — pick a smaller photo.' }
  };

  for (var k in DICT2) { DICT[k] = DICT2[k]; }
  for (var k in DICT3) { DICT[k] = DICT3[k]; }

  var LANGS = ['mr', 'hi', 'en'];
  var lang = 'mr';
  try {
    var saved = global.localStorage && global.localStorage.getItem('utsah-gym-lang');
    if (saved && LANGS.indexOf(saved) !== -1) lang = saved;
  } catch (e) { /* storage unavailable — keep Marathi default */ }

  function t(key) {
    var entry = DICT[key];
    if (!entry) return key;
    return entry[lang] || entry.en || key;
  }

  function setLang(next) {
    if (LANGS.indexOf(next) === -1) return false;
    lang = next;
    try { if (global.localStorage) global.localStorage.setItem('utsah-gym-lang', next); } catch (e) {}
    if (global.document) {
      var ev = null;
      try { ev = new global.CustomEvent('utsah-lang-change', { detail: { lang: lang } }); } catch (e2) {}
      if (ev) global.document.dispatchEvent(ev);
    }
    return true;
  }

  /* add(dict): merge extra dictionaries (Worker C merges crm/gst/admin keys).
   * Two shapes are accepted (the modules pass the per-language one):
   *  - flat: { key: { mr: '..', hi: '..', en: '..' }, ... }
   *  - per-language: { mr: { key: '..' }, hi: {...}, en: {...} }
   * Previously only the flat shape was handled, so the per-language
   * module keys never registered and t() returned the raw key (e.g.
   * "admin.pinTitle" showed on screen instead of the label). */
  function add(dict) {
    if (!dict) return;
    for (var k in dict) {
      var v = dict[k];
      if (LANGS.indexOf(k) !== -1 && v && typeof v === 'object') {
        for (var key in v) {
          if (!DICT[key]) DICT[key] = {};
          DICT[key][k] = v[key];
        }
      } else {
        DICT[k] = v;
      }
    }
  }

  function getLang() { return lang; }
  function keys() { return Object.keys(DICT); }

  /* fmtINR(paise) — amounts are stored in paise; display ₹ with Indian grouping.
   * fmtINR(100000) -> "₹1,000"; fmtINR(49900) -> "₹499" */
  function fmtINR(paise) {
    var n = Number(paise);
    if (!isFinite(n)) n = 0;
    var rupees = Math.round(n) / 100;
    var frac = (rupees % 1) !== 0;
    var str = rupees.toLocaleString('en-IN', { maximumFractionDigits: 2, minimumFractionDigits: frac ? 2 : 0 });
    return '₹' + str;
  }

  /* fmtDate(d) — Date | ISO string | timestamp (ms) | Firestore Timestamp
   * ({toMillis}) -> "DD-MM-YYYY" */
  function fmtDate(d) {
    var ms = null;
    if (d == null || d === '') return '';
    if (d instanceof Date) ms = d.getTime();
    else if (typeof d === 'number') ms = d;
    else if (typeof d === 'object' && typeof d.toMillis === 'function') ms = d.toMillis();
    else ms = new Date(d).getTime();
    if (ms == null || isNaN(ms)) return '';
    var dt = new Date(ms);
    function p(x) { return (x < 10 ? '0' : '') + x; }
    return p(dt.getDate()) + '-' + p(dt.getMonth() + 1) + '-' + dt.getFullYear();
  }

  /* nextReceiptNo(list) — pure sequencing: existing receipts [{no:'UG-0001'}]
   * -> next "UG-0002". Empty list -> "UG-0001". */
  function nextReceiptNo(list) {
    var max = 0;
    (list || []).forEach(function (r) {
      var no = (r && (r.no || r.receiptNo || r.number)) || '';
      var m = /(\d+)\s*$/.exec(String(no));
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    var n = max + 1;
    return 'UG-' + ('0000' + n).slice(-4);
  }

  var I18N = {
    t: t, setLang: setLang, add: add, getLang: getLang, keys: keys,
    fmtINR: fmtINR, fmtDate: fmtDate, nextReceiptNo: nextReceiptNo,
    _dict: DICT, LANGS: LANGS
  };

  global.I18N = I18N;
  if (typeof module !== 'undefined' && module.exports) module.exports = I18N;
})(typeof window !== 'undefined' ? window : globalThis);
