/* Utsah Gym — Enquiry CRM (Worker C)
 * window.CRM + registers window.Screens.crm
 * Store contract (Worker A, app/js/store.js): Store.listEnquiries(filter),
 * Store.saveEnquiry(enquiry), Store.convertEnquiry(enquiryId),
 * Store.findEnquiryByMobile(mobile), Store.mergeEnquiries(keepId, dupId),
 * Store.saveTemplate(type, lang, text), Store.getTemplates(),
 * Store.listMessagesToday(), Store.logMessage(entry), Store.listStaff()
 * PDF/download helpers (Worker B): window.App.download (guarded).
 * Phase 1 messages are TAP-TO-SEND only — nothing is sent automatically.
 * Amounts in paise. Dates shown DD-MM-YYYY.
 */
(function () {
  'use strict';

  /* ---------- i18n keys (merged into Worker B's I18N) ---------- */
  var KEYS = {
    mr: {
      'crm.title': 'चौकशी',
      'crm.subtitle': 'नवीन लोक, फॉलो-अप आणि जॉईन झालेले मेंबर — सगळं एकाच जागी.',
      'crm.all': 'सगळ्या',
      'crm.today': 'आजच्या',
      'crm.overdue': 'उशीर झालेल्या',
      'crm.tocall': 'कॉल करायच्या',
      'crm.upcoming': 'पुढच्या',
      'crm.add': 'नवीन चौकशी जोडा',
      'crm.edit': 'चौकशी बदला',
      'crm.detail': 'चौकशीची माहिती',
      'crm.name': 'नाव',
      'crm.mobile': 'मोबाईल नंबर',
      'crm.goal': 'ध्येय',
      'crm.services': 'कोणत्या सेवा हव्या आहेत',
      'crm.source': 'कुठून कळलं',
      'crm.temperature': 'किती इच्छुक आहेत',
      'crm.hot': 'लगेच जॉईन करणार',
      'crm.warm': 'विचार करत आहेत',
      'crm.cold': 'फक्त माहिती हवी आहे',
      'crm.followupDate': 'फॉलो-अप तारीख',
      'crm.followupTime': 'फॉलो-अप वेळ',
      'crm.trialBooked': 'फ्री ट्रायल बुक केली आहे',
      'crm.trialDate': 'ट्रायलची तारीख',
      'crm.staff': 'जबाबदारी कोणाची',
      'crm.notes': 'नोंद',
      'crm.status': 'स्थिती',
      'crm.stNew': 'नवीन',
      'crm.stContacted': 'बोलणं झालं',
      'crm.stTrialBooked': 'ट्रायल बुक केली',
      'crm.stTrialDone': 'ट्रायल झाली',
      'crm.stJoined': 'जॉईन झाले',
      'crm.stLost': 'जॉईन झाले नाहीत',
      'crm.lostReason': 'का जॉईन झाले नाहीत',
      'crm.lostFee': 'फी जास्त वाटली',
      'crm.lostDistance': 'जिम लांब आहे',
      'crm.lostTiming': 'वेळ जमत नाही',
      'crm.lostOther': 'दुसरं जिम निवडलं',
      'crm.lostNoAnswer': 'फोन उचलला नाही',
      'crm.call': 'कॉल करा',
      'crm.convert': 'मेंबर करा',
      'crm.converted': 'मेंबर झाले — फी भरण्याच्या पेजवर जा.',
      'crm.convertConfirm': 'या चौकशीतून मेंबर बनवायचा आहे का? नाव, मोबाईल आणि ध्येय आपोआप जाईल.',
      'crm.duplicate': 'हा मोबाईल नंबर आधीच आहे',
      'crm.duplicateText': 'या नंबरवर आधीच एक चौकशी आहे. दोन्ही एकत्र करायच्या आहेत का?',
      'crm.merge': 'एकत्र करा',
      'crm.keepSeparate': 'वेगळं ठेवा',
      'crm.save': 'जतन करा',
      'crm.cancel': 'रद्द करा',
      'crm.back': 'मागे',
      'crm.delete': 'काढून टाका',
      'crm.noEnquiries': 'या यादीत अजून कोणी नाही.',
      'crm.stats': 'आकडेवारी',
      'crm.bySource': 'कुठून आले — स्रोताप्रमाणे',
      'crm.conversion': 'जॉईन होण्याचं प्रमाण',
      'crm.lostReasons': 'का जॉईन झाले नाहीत',
      'crm.staffFollowups': 'कर्मचाऱ्याप्रमाणे फॉलो-अप',
      'crm.templates': 'मेसेजचे नमुने',
      'crm.templatesNote': 'हे नमुने तुम्ही बदलू शकता. {name} {amount} {date} {gym} ही जागा आपोआप भरली जाते.',
      'crm.messagesToday': 'आज पाठवायचे मेसेज',
      'crm.tapToSend': 'हे मेसेज आपोआप जात नाहीत. तुम्ही बटण दाबलं की व्हॉट्सॲप उघडेल आणि मेसेज पाठवता येईल.',
      'crm.send': 'व्हॉट्सॲपवर पाठवा',
      'crm.sentLog': 'पाठवलेल्या मेसेजची नोंद',
      'crm.noMessages': 'आज पाठवायला काही नाही.',
      'crm.editTemplate': 'नमुना बदला',
      'crm.templateSaved': 'नमुना जतन झाला.',
      'crm.saved': 'जतन झालं.',
      'crm.required': 'नाव आणि मोबाईल नंबर भरणं गरजेचं आहे.',
      'crm.invalidMobile': 'बरोबर मोबाईल नंबर टाका — १० आकडे.',
      'crm.search': 'नाव किंवा नंबर शोधा',
      'crm.followupOn': 'फॉलो-अप',
      'crm.trialOn': 'ट्रायल',
      'crm.sourceWalkin': 'थेट आले',
      'crm.sourceReferral': 'ओळखीने',
      'crm.sourceInstagram': 'इन्स्टाग्राम',
      'crm.sourceFacebook': 'फेसबुक',
      'crm.sourceGoogle': 'गुगल',
      'crm.sourceWebsite': 'वेबसाईट',
      'crm.sourceQR': 'क्यूआर कोड',
      'crm.sourcePoster': 'पोस्टर',
      'crm.sourceOther': 'इतर',
      'crm.storeMissing': 'चौकशीची माहिती अजून उपलब्ध नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.',
      'crm.tplReceipt': 'फी भरल्यावरची पावती',
      'crm.tplFeeDue': 'फी बाकी आहे — आठवण',
      'crm.tplExpiring': 'प्लॅन संपत आहे',
      'crm.tplExpired': 'प्लॅन संपला आहे',
      'crm.tplBirthday': 'वाढदिवसाच्या शुभेच्छा',
      'crm.tplWelcome': 'स्वागत मेसेज',
      'crm.tplFollowup': 'चौकशी फॉलो-अप',
      'crm.tplFestival': 'सणाची ऑफर'
    },
    hi: {
      'crm.title': 'पूछताछ',
      'crm.subtitle': 'नए लोग, फॉलो-अप और जॉइन किए हुए मेंबर — सब एक जगह।',
      'crm.all': 'सभी',
      'crm.today': 'आज की',
      'crm.overdue': 'देरी वाली',
      'crm.tocall': 'कॉल करनी है',
      'crm.upcoming': 'आने वाली',
      'crm.add': 'नई पूछताछ जोड़ें',
      'crm.edit': 'पूछताछ बदलें',
      'crm.detail': 'पूछताछ की जानकारी',
      'crm.name': 'नाम',
      'crm.mobile': 'मोबाइल नंबर',
      'crm.goal': 'लक्ष्य',
      'crm.services': 'कौन सी सेवाएँ चाहिए',
      'crm.source': 'कहाँ से पता चला',
      'crm.temperature': 'कितने इच्छुक हैं',
      'crm.hot': 'तुरंत जॉइन करेंगे',
      'crm.warm': 'सोच रहे हैं',
      'crm.cold': 'सिर्फ जानकारी चाहिए',
      'crm.followupDate': 'फॉलो-अप तारीख',
      'crm.followupTime': 'फॉलो-अप समय',
      'crm.trialBooked': 'फ्री ट्रायल बुक की है',
      'crm.trialDate': 'ट्रायल की तारीख',
      'crm.staff': 'जिम्मेदारी किसकी',
      'crm.notes': 'नोट',
      'crm.status': 'स्थिति',
      'crm.stNew': 'नई',
      'crm.stContacted': 'बात हुई',
      'crm.stTrialBooked': 'ट्रायल बुक हुई',
      'crm.stTrialDone': 'ट्रायल हुई',
      'crm.stJoined': 'जॉइन किया',
      'crm.stLost': 'जॉइन नहीं किया',
      'crm.lostReason': 'जॉइन क्यों नहीं किया',
      'crm.lostFee': 'फीस ज़्यादा लगी',
      'crm.lostDistance': 'जिम दूर है',
      'crm.lostTiming': 'समय नहीं मिलता',
      'crm.lostOther': 'दूसरा जिम चुना',
      'crm.lostNoAnswer': 'फोन नहीं उठाया',
      'crm.call': 'कॉल करें',
      'crm.convert': 'मेंबर बनाएँ',
      'crm.converted': 'मेंबर बन गए — फीस भरने वाले पेज पर जाएँ।',
      'crm.convertConfirm': 'क्या इस पूछताछ से मेंबर बनाना है? नाम, मोबाइल और लक्ष्य अपने आप चला जाएगा।',
      'crm.duplicate': 'यह मोबाइल नंबर पहले से है',
      'crm.duplicateText': 'इस नंबर पर पहले से एक पूछताछ है। क्या दोनों को एक करना है?',
      'crm.merge': 'एक करें',
      'crm.keepSeparate': 'अलग रखें',
      'crm.save': 'सहेजें',
      'crm.cancel': 'रद्द करें',
      'crm.back': 'वापस',
      'crm.delete': 'हटाएँ',
      'crm.noEnquiries': 'इस सूची में अभी कोई नहीं है।',
      'crm.stats': 'आँकड़े',
      'crm.bySource': 'कहाँ से आए — स्रोत के हिसाब से',
      'crm.conversion': 'जॉइन होने का अनुपात',
      'crm.lostReasons': 'जॉइन क्यों नहीं किया',
      'crm.staffFollowups': 'कर्मचारी के हिसाब से फॉलो-अप',
      'crm.templates': 'मेसेज के नमूने',
      'crm.templatesNote': 'ये नमूने आप बदल सकते हैं। {name} {amount} {date} {gym} जगह अपने आप भर जाती है।',
      'crm.messagesToday': 'आज भेजने वाले मेसेज',
      'crm.tapToSend': 'ये मेसेज अपने आप नहीं जाते। बटन दबाते ही व्हाट्सएप खुलेगा और मेसेज भेजा जा सकेगा।',
      'crm.send': 'व्हाट्सएप पर भेजें',
      'crm.sentLog': 'भेजे गए मेसेज का रिकॉर्ड',
      'crm.noMessages': 'आज भेजने को कुछ नहीं है।',
      'crm.editTemplate': 'नमूना बदलें',
      'crm.templateSaved': 'नमूना सहेजा गया।',
      'crm.saved': 'सहेजा गया।',
      'crm.required': 'नाम और मोबाइल नंबर भरना ज़रूरी है।',
      'crm.invalidMobile': 'सही मोबाइल नंबर डालें — १० अंक।',
      'crm.search': 'नाम या नंबर खोजें',
      'crm.followupOn': 'फॉलो-अप',
      'crm.trialOn': 'ट्रायल',
      'crm.sourceWalkin': 'सीधे आए',
      'crm.sourceReferral': 'पहचान से',
      'crm.sourceInstagram': 'इंस्टाग्राम',
      'crm.sourceFacebook': 'फेसबुक',
      'crm.sourceGoogle': 'गूगल',
      'crm.sourceWebsite': 'वेबसाइट',
      'crm.sourceQR': 'क्यूआर कोड',
      'crm.sourcePoster': 'पोस्टर',
      'crm.sourceOther': 'अन्य',
      'crm.storeMissing': 'पूछताछ की जानकारी अभी उपलब्ध नहीं है। कृपया थोड़ी देर में फिर से कोशिश करें।',
      'crm.tplReceipt': 'फीस भरने पर रसीद',
      'crm.tplFeeDue': 'फीस बाकी है — याद दिलाना',
      'crm.tplExpiring': 'प्लान खत्म हो रहा है',
      'crm.tplExpired': 'प्लान खत्म हो गया है',
      'crm.tplBirthday': 'जन्मदिन की शुभकामनाएँ',
      'crm.tplWelcome': 'स्वागत संदेश',
      'crm.tplFollowup': 'पूछताछ फॉलो-अप',
      'crm.tplFestival': 'त्योहार की ऑफर'
    },
    en: {
      'crm.title': 'Enquiries',
      'crm.subtitle': 'New people, follow-ups and joined members — all in one place.',
      'crm.all': 'All',
      'crm.today': 'Today',
      'crm.overdue': 'Overdue',
      'crm.tocall': 'To call',
      'crm.upcoming': 'Upcoming',
      'crm.add': 'Add enquiry',
      'crm.edit': 'Edit enquiry',
      'crm.detail': 'Enquiry details',
      'crm.name': 'Name',
      'crm.mobile': 'Mobile number',
      'crm.goal': 'Goal',
      'crm.services': 'Services interested in',
      'crm.source': 'How they found us',
      'crm.temperature': 'How keen they are',
      'crm.hot': 'Ready to join now',
      'crm.warm': 'Thinking about it',
      'crm.cold': 'Just wants information',
      'crm.followupDate': 'Follow-up date',
      'crm.followupTime': 'Follow-up time',
      'crm.trialBooked': 'Free trial booked',
      'crm.trialDate': 'Trial date',
      'crm.staff': 'Assigned to',
      'crm.notes': 'Notes',
      'crm.status': 'Status',
      'crm.stNew': 'New',
      'crm.stContacted': 'Contacted',
      'crm.stTrialBooked': 'Trial booked',
      'crm.stTrialDone': 'Trial done',
      'crm.stJoined': 'Joined',
      'crm.stLost': 'Lost',
      'crm.lostReason': 'Why they did not join',
      'crm.lostFee': 'Fee felt high',
      'crm.lostDistance': 'Gym too far',
      'crm.lostTiming': 'Timing does not suit',
      'crm.lostOther': 'Chose another gym',
      'crm.lostNoAnswer': 'Did not answer the phone',
      'crm.call': 'Call',
      'crm.convert': 'Make member',
      'crm.converted': 'Made a member — go to the fee collection page.',
      'crm.convertConfirm': 'Make a member from this enquiry? Name, mobile and goal will carry over automatically.',
      'crm.duplicate': 'This mobile number already exists',
      'crm.duplicateText': 'There is already an enquiry on this number. Merge the two?',
      'crm.merge': 'Merge',
      'crm.keepSeparate': 'Keep separate',
      'crm.save': 'Save',
      'crm.cancel': 'Cancel',
      'crm.back': 'Back',
      'crm.delete': 'Delete',
      'crm.noEnquiries': 'Nobody in this list yet.',
      'crm.stats': 'Stats',
      'crm.bySource': 'Where they came from — by source',
      'crm.conversion': 'Conversion rate',
      'crm.lostReasons': 'Why they did not join',
      'crm.staffFollowups': 'Follow-ups by staff',
      'crm.templates': 'Message templates',
      'crm.templatesNote': 'You can edit these templates. {name} {amount} {date} {gym} are filled in automatically.',
      'crm.messagesToday': 'Messages to send today',
      'crm.tapToSend': 'These messages are NOT sent automatically. Tap the button and WhatsApp opens so you can send it.',
      'crm.send': 'Send on WhatsApp',
      'crm.sentLog': 'Sent messages log',
      'crm.noMessages': 'Nothing to send today.',
      'crm.editTemplate': 'Edit template',
      'crm.templateSaved': 'Template saved.',
      'crm.saved': 'Saved.',
      'crm.required': 'Name and mobile number are required.',
      'crm.invalidMobile': 'Enter a correct mobile number — 10 digits.',
      'crm.search': 'Search name or number',
      'crm.followupOn': 'Follow-up',
      'crm.trialOn': 'Trial',
      'crm.sourceWalkin': 'Walk-in',
      'crm.sourceReferral': 'Referral',
      'crm.sourceInstagram': 'Instagram',
      'crm.sourceFacebook': 'Facebook',
      'crm.sourceGoogle': 'Google',
      'crm.sourceWebsite': 'Website',
      'crm.sourceQR': 'QR code',
      'crm.sourcePoster': 'Poster',
      'crm.sourceOther': 'Other',
      'crm.storeMissing': 'Enquiry data is not available yet. Please try again in a little while.',
      'crm.tplReceipt': 'Receipt after payment',
      'crm.tplFeeDue': 'Fee due reminder',
      'crm.tplExpiring': 'Plan expiring soon',
      'crm.tplExpired': 'Plan expired',
      'crm.tplBirthday': 'Birthday wish',
      'crm.tplWelcome': 'Welcome message',
      'crm.tplFollowup': 'Enquiry follow-up',
      'crm.tplFestival': 'Festival offer'
    }
  };

  /* ---------- default WhatsApp templates: 8 types x 3 languages ---------- */
  var TEMPLATE_TYPES = [
    'receipt', 'feeDue', 'expiring', 'expired',
    'birthday', 'welcome', 'followup', 'festival'
  ];
  var TEMPLATE_LABEL_KEYS = {
    receipt: 'crm.tplReceipt', feeDue: 'crm.tplFeeDue', expiring: 'crm.tplExpiring',
    expired: 'crm.tplExpired', birthday: 'crm.tplBirthday', welcome: 'crm.tplWelcome',
    followup: 'crm.tplFollowup', festival: 'crm.tplFestival'
  };
  var DEFAULT_TEMPLATES = {
    receipt: {
      mr: 'नमस्कार {name}, तुमची {amount} रुपयांची फी {gym} मध्ये मिळाली आहे. धन्यवाद! तुमचा प्लॅन {date} पर्यंत चालू आहे.',
      hi: 'नमस्ते {name}, आपकी {amount} रुपये की फीस {gym} में मिल गई है। धन्यवाद! आपका प्लान {date} तक चालू है।',
      en: 'Hello {name}, we received your fee of Rs {amount} at {gym}. Thank you! Your plan is active till {date}.'
    },
    feeDue: {
      mr: 'नमस्कार {name}, तुमची {amount} रुपयांची फी {date} पर्यंत भरायची आहे. {gym} मध्ये येऊन किंवा ऑनलाइन भरा. धन्यवाद!',
      hi: 'नमस्ते {name}, आपकी {amount} रुपये की फीस {date} तक भरनी है। {gym} में आकर या ऑनलाइन भरें। धन्यवाद!',
      en: 'Hello {name}, your fee of Rs {amount} is due by {date}. Please pay at {gym} or online. Thank you!'
    },
    expiring: {
      mr: 'नमस्कार {name}, तुमचा {gym} मधला प्लॅन {date} ला संपत आहे. प्लॅन चालू ठेवायचा असेल तर लवकर नूतनीकरण करा.',
      hi: 'नमस्ते {name}, {gym} में आपका प्लान {date} को खत्म हो रहा है। प्लान चालू रखना हो तो जल्द नवीनीकरण करें।',
      en: 'Hello {name}, your plan at {gym} expires on {date}. Please renew soon to keep it active.'
    },
    expired: {
      mr: 'नमस्कार {name}, तुमचा {gym} मधला प्लॅन {date} ला संपला आहे. पुन्हा सुरू करायचा असेल तर जिममध्ये या.',
      hi: 'नमस्ते {name}, {gym} में आपका प्लान {date} को खत्म हो गया है। फिर से शुरू करना हो तो जिम में आएँ।',
      en: 'Hello {name}, your plan at {gym} expired on {date}. Please visit the gym to restart it.'
    },
    birthday: {
      mr: 'वाढदिवसाच्या खूप खूप शुभेच्छा {name}! {gym} परिवाराकडून तुम्हाला उत्तम आरोग्य आणि यश मिळो हीच इच्छा.',
      hi: 'जन्मदिन की बहुत-बहुत शुभकामनाएँ {name}! {gym} परिवार की ओर से आपको उत्तम स्वास्थ्य और सफलता मिले।',
      en: 'Happy birthday {name}! The {gym} family wishes you great health and success.'
    },
    welcome: {
      mr: 'नमस्कार {name}, {gym} मध्ये तुमचं स्वागत आहे! तुमचा प्लॅन {date} पर्यंत चालू आहे. काही मदत लागली तर जिममध्ये विचारा.',
      hi: 'नमस्ते {name}, {gym} में आपका स्वागत है! आपका प्लान {date} तक चालू है। कोई मदद चाहिए तो जिम में पूछें।',
      en: 'Hello {name}, welcome to {gym}! Your plan is active till {date}. Ask at the gym if you need any help.'
    },
    followup: {
      mr: 'नमस्कार {name}, तुम्ही {gym} बद्दल चौकशी केली होती. फ्री ट्रायल घ्यायची असेल तर आम्हाला कळवा. धन्यवाद!',
      hi: 'नमस्ते {name}, आपने {gym} के बारे में पूछताछ की थी। फ्री ट्रायल लेनी हो तो हमें बताएँ। धन्यवाद!',
      en: 'Hello {name}, you enquired about {gym}. Let us know if you would like to take a free trial. Thank you!'
    },
    festival: {
      mr: 'नमस्कार {name}, सणाच्या शुभेच्छा! {gym} मध्ये खास ऑफर आहे — {date} पर्यंत जॉईन करा आणि सूट मिळवा.',
      hi: 'नमस्ते {name}, त्योहार की शुभकामनाएँ! {gym} में खास ऑफर है — {date} तक जॉइन करें और छूट पाएँ।',
      en: 'Hello {name}, festival greetings! {gym} has a special offer — join by {date} and get a discount.'
    }
  };

  var SOURCES = ['walkin', 'referral', 'instagram', 'facebook', 'google', 'website', 'qr', 'poster', 'other'];
  var STATUSES = ['New', 'Contacted', 'Trial booked', 'Trial done', 'Joined', 'Lost'];
  var STATUS_KEYS = {
    'New': 'crm.stNew', 'Contacted': 'crm.stContacted', 'Trial booked': 'crm.stTrialBooked',
    'Trial done': 'crm.stTrialDone', 'Joined': 'crm.stJoined', 'Lost': 'crm.stLost'
  };
  var LOST_REASONS = ['lostFee', 'lostDistance', 'lostTiming', 'lostOther', 'lostNoAnswer'];
  var LOST_KEYS = {
    lostFee: 'crm.lostFee', lostDistance: 'crm.lostDistance', lostTiming: 'crm.lostTiming',
    lostOther: 'crm.lostOther', lostNoAnswer: 'crm.lostNoAnswer'
  };
  var TABS = ['all', 'today', 'overdue', 'tocall', 'upcoming'];

  /* ---------- pure helpers (also exported for node tests) ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtINR(paise) {
    var n = Math.round((paise || 0) / 100);
    return '₹' + n.toLocaleString('en-IN');
  }
  function fmtDate(d) {
    if (!d) return '';
    var dt = d instanceof Date ? d : new Date(d);
    if (isNaN(dt.getTime())) return '';
    var dd = String(dt.getDate()).padStart(2, '0');
    var mm = String(dt.getMonth() + 1).padStart(2, '0');
    return dd + '-' + mm + '-' + dt.getFullYear();
  }
  function sameDay(a, b) {
    var x = new Date(a), y = new Date(b);
    return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
  }
  function isOverdue(e, now) {
    if (!e.followupDate || e.status === 'Joined' || e.status === 'Lost') return false;
    var d = new Date(e.followupDate);
    return d < now && !sameDay(d, now);
  }
  function tabFilter(list, tab, now) {
    now = now || new Date();
    return list.filter(function (e) {
      if (tab === 'all') return true;
      if (tab === 'today') return e.followupDate && sameDay(e.followupDate, now);
      if (tab === 'overdue') return isOverdue(e, now);
      if (tab === 'tocall') return e.status !== 'Joined' && e.status !== 'Lost' && e.followupDate && new Date(e.followupDate) <= now;
      if (tab === 'upcoming') return e.followupDate && new Date(e.followupDate) > now && !sameDay(e.followupDate, now);
      return true;
    });
  }
  function fillTemplate(text, data) {
    return String(text || '')
      .replace(/\{name\}/g, data.name || '')
      .replace(/\{amount\}/g, data.amount || '')
      .replace(/\{date\}/g, data.date || '')
      .replace(/\{gym\}/g, data.gym || '');
  }
  function waLink(mobile, text) {
    var digits = String(mobile || '').replace(/\D/g, '');
    if (digits.length === 10) digits = '91' + digits;
    return 'https://wa.me/' + digits + '?text=' + encodeURIComponent(text || '');
  }
  function validMobile(mobile) {
    return /^\d{10}$/.test(String(mobile || '').replace(/[\s-]/g, ''));
  }
  function conversionStats(list) {
    var bySource = {}, lost = {}, staff = {};
    var joined = 0;
    list.forEach(function (e) {
      var s = bySource[e.source || 'other'] || (bySource[e.source || 'other'] = { total: 0, joined: 0 });
      s.total++;
      if (e.status === 'Joined') { s.joined++; joined++; }
      if (e.status === 'Lost' && e.lostReason) lost[e.lostReason] = (lost[e.lostReason] || 0) + 1;
      if (e.assignedStaff) staff[e.assignedStaff] = (staff[e.assignedStaff] || 0) + 1;
    });
    Object.keys(bySource).forEach(function (k) {
      bySource[k].rate = bySource[k].total ? Math.round(100 * bySource[k].joined / bySource[k].total) : 0;
    });
    return {
      total: list.length, joined: joined,
      rate: list.length ? Math.round(100 * joined / list.length) : 0,
      bySource: bySource, lost: lost, staff: staff
    };
  }

  var pure = {
    esc: esc, fmtINR: fmtINR, fmtDate: fmtDate, sameDay: sameDay,
    isOverdue: isOverdue, tabFilter: tabFilter, fillTemplate: fillTemplate,
    waLink: waLink, validMobile: validMobile, conversionStats: conversionStats,
    templateTypes: TEMPLATE_TYPES, defaultTemplates: DEFAULT_TEMPLATES
  };

  /* ---------- browser wiring ---------- */
  if (typeof window !== 'undefined') {
    if (window.I18N && typeof window.I18N.add === 'function') window.I18N.add(KEYS);
    var T = function (k) {
      if (window.I18N && typeof window.I18N.t === 'function') return window.I18N.t(k);
      return (KEYS.en && KEYS.en[k]) || k;
    };
    var lang = function () {
      return (window.I18N && typeof window.I18N.getLang === 'function') ? window.I18N.getLang() : 'mr';
    };

    function storeFn(name) {
      var s = window.Store;
      if (!s || typeof s[name] !== 'function') return null;
      return s[name].bind(s);
    }
    async function callStore(name) {
      var fn = storeFn(name);
      if (!fn) throw new Error('Store.' + name + ' unavailable');
      var args = Array.prototype.slice.call(arguments, 1);
      return await fn.apply(null, args);
    }

    /* Gym resolution + demo routing (integration fix).
     * EVERY Store function takes gymId FIRST (Worker A contract), but
     * this module's original calls never passed one — the options object
     * landed in the gymId slot and every call failed against the real
     * Store. call() below resolves the current gym id once and prepends
     * it; in demo mode it answers from Demo's in-memory sample data
     * instead of Firestore (a 'demo-gym' doc does not exist there). */
    var gymIdCache = null;
    function inDemo() {
      return !!(window.App && typeof window.App.isDemo === 'function' && window.App.isDemo());
    }
    function gymId() {
      if (inDemo()) return Promise.resolve('demo-gym');
      if (gymIdCache) return Promise.resolve(gymIdCache);
      if (window.App && typeof window.App.resolveGymId === 'function') {
        return window.App.resolveGymId().then(function (id) { gymIdCache = id; return id; });
      }
      return Promise.resolve(null);
    }
    function normMobile(m) { return String(m || '').replace(/\D/g, '').slice(-10); }
    async function call(name) {
      var args = Array.prototype.slice.call(arguments, 1);
      if (inDemo()) return demoCall(name, args);
      var id = await gymId();
      if (!id) throw new Error('Store.' + name + ' unavailable (no gym)');
      return await callStore.apply(null, [name, id].concat(args));
    }
    /* Demo-mode equivalents (in-memory sample data only, nothing saved). */
    async function demoCall(name, args) {
      var D = window.Demo;
      var list = function (kind) { return (D && typeof D.list === 'function') ? D.list(kind) : []; };
      switch (name) {
        case 'listEnquiries': return list('enquiries');
        case 'findEnquiryByMobile': {
          var needle = normMobile(args[0]);
          return list('enquiries').find(function (e) {
            return normMobile(e.mobile) === needle && e.status !== 'Joined' && e.status !== 'Lost';
          }) || null;
        }
        case 'saveEnquiry': {
          var data = args[0] || {};
          if (data.id) { D.update('enquiries', data.id, data); return data.id; }
          var rec = Object.assign({}, data, {
            id: 'demo-enq-' + Date.now(), mobile: normMobile(data.mobile),
            status: data.status || 'New', createdAt: Date.now()
          });
          D.add('enquiries', rec);
          return rec.id;
        }
        case 'mergeEnquiries':
          if (args[1]) D.remove('enquiries', args[1]);
          return { merged: !!args[1], keepId: args[0] };
        case 'convertEnquiry': {
          var enq = list('enquiries').find(function (e) { return String(e.id) === String(args[0]); });
          if (!enq) return null;
          D.update('enquiries', enq.id, { status: 'Joined' });
          var created = D.add('members', {
            id: 'demo-m-' + Date.now(),
            memberNo: 'UG' + (1000 + list('members').length + 1),
            name: enq.name, mobile: enq.mobile, goal: enq.goal || '',
            status: 'active', duePaise: 0, planEnd: null
          });
          return created.id;
        }
        case 'listStaff': return list('staff');
        case 'getTemplates': return null; // built-in defaults apply
        case 'saveTemplate': return true; // kept in memory (state.templates)
        case 'listMessagesToday': {
          // Same IST date key the Store writes (see store.js logMessage).
          var today = new Date(Date.now() + (5 * 60 + 30) * 60000).toISOString().slice(0, 10);
          return list('messages').filter(function (m) { return m.dateKey === today; });
        }
        case 'listMessages': {
          var msgs = list('messages').slice();
          msgs.sort(function (a, b) { return ((b.sentAt || b.createdAt || 0) - (a.sentAt || a.createdAt || 0)); });
          return msgs;
        }
        case 'logMessage': {
          // Demo: store the sent message in the in-memory messages list
          // (previously this just returned true, so the demo sent-log
          // stayed empty). Mirrors Store.logMessage's fields.
          var data = args[0] || {};
          var rec = Object.assign({}, data, {
            id: 'demo-msg-' + Date.now(),
            dateKey: new Date(Date.now() + (5 * 60 + 30) * 60000).toISOString().slice(0, 10),
            status: data.status || 'prepared',
            sentAt: data.sentAt || null,
            createdAt: Date.now()
          });
          D.add('messages', rec);
          return rec.id;
        }
        case 'getSettings': return D ? D.sampleGym() : null;
        default: throw new Error('Store.' + name + ' unavailable in demo');
      }
    }
    function screenEl() { return document.getElementById('screen'); }
    function toast(msg) {
      if (window.App && typeof window.App.toast === 'function') window.App.toast(msg);
      else alert(msg);
    }

    var state = { tab: 'all', query: '', templates: null };
    // Same cache pattern as admin.js: a language switch re-renders from
    // this instead of waiting on Firestore again. Keyed by tab, because
    // the list is fetched per tab.
    var lastList = {};
    var lastListAt = {};
    var LIST_CACHE_MS = 60000; // 1 minute

    function sourceLabel(src) {
      var map = {
        walkin: 'crm.sourceWalkin', referral: 'crm.sourceReferral', instagram: 'crm.sourceInstagram',
        facebook: 'crm.sourceFacebook', google: 'crm.sourceGoogle', website: 'crm.sourceWebsite',
        qr: 'crm.sourceQR', poster: 'crm.sourcePoster', other: 'crm.sourceOther'
      };
      return T(map[src] || 'crm.sourceOther');
    }
    function statusLabel(st) { return T(STATUS_KEYS[st] || 'crm.stNew'); }
    function tempLabel(tmp) {
      return tmp === 'Hot' ? T('crm.hot') : tmp === 'Warm' ? T('crm.warm') : T('crm.cold');
    }

    async function loadTemplates() {
      if (state.templates) return state.templates;
      var saved = null;
      try { saved = await call('getTemplates'); } catch (e) { saved = null; }
      var merged = {};
      TEMPLATE_TYPES.forEach(function (type) {
        merged[type] = {};
        ['mr', 'hi', 'en'].forEach(function (l) {
          merged[type][l] = (saved && saved[type] && saved[type][l]) || DEFAULT_TEMPLATES[type][l];
        });
      });
      state.templates = merged;
      return merged;
    }

    async function loadList(tab) {
      return await call('listEnquiries', tab) || [];
    }

    async function render(force) {
      var el = screenEl();
      if (!el) return;
      var list = [];
      if (!force && lastList[state.tab] && (Date.now() - (lastListAt[state.tab] || 0)) < LIST_CACHE_MS) {
        // Language switch / quick revisit: rebuild the labels from the
        // cached list, instantly, in the current language.
        list = lastList[state.tab];
      } else {
        try {
          list = await loadList(state.tab);
          lastList[state.tab] = list;
          lastListAt[state.tab] = Date.now();
        } catch (e) {
          el.innerHTML = '<div class="card"><h2>' + esc(T('crm.title')) + '</h2><p>' + esc(T('crm.storeMissing')) + '</p></div>';
          return;
        }
      }
      // Client-side tab filter as well, so tabs stay correct whatever Store returns.
      var filtered = tabFilter(list, state.tab);
      if (state.query) {
        var q = state.query.toLowerCase();
        filtered = filtered.filter(function (e) {
          return (e.name || '').toLowerCase().indexOf(q) >= 0 ||
            String(e.mobile || '').indexOf(q) >= 0;
        });
      }
      var stats = conversionStats(list);
      var tabsHtml = TABS.map(function (tab) {
        var n = tabFilter(list, tab).length;
        return '<button class="tab' + (state.tab === tab ? ' active' : '') + '" data-tab="' + tab + '">' +
          esc(T('crm.' + tab)) + ' (' + n + ')</button>';
      }).join('');
      var rowsHtml = filtered.length ? filtered.map(function (e) {
        return '<div class="list-row" data-id="' + esc(e.id || '') + '">' +
          '<div><strong>' + esc(e.name || '') + '</strong> · ' + esc(e.mobile || '') + '<br>' +
          '<span class="muted">' + esc(statusLabel(e.status)) + ' · ' + esc(tempLabel(e.temperature)) +
          (e.followupDate ? ' · ' + esc(T('crm.followupOn')) + ' ' + esc(fmtDate(e.followupDate)) : '') +
          (e.trialBooked && e.trialDate ? ' · ' + esc(T('crm.trialOn')) + ' ' + esc(fmtDate(e.trialDate)) : '') +
          '</span></div>' +
          '<div class="row-actions"><a class="btn small" href="tel:' + esc(String(e.mobile || '').replace(/\D/g, '')) + '">' + esc(T('crm.call')) + '</a> ' +
          '<button class="btn small" data-act="detail">' + esc(T('crm.detail')) + '</button></div></div>';
      }).join('') : '<p class="muted">' + esc(T('crm.noEnquiries')) + '</p>';

      var bySourceHtml = Object.keys(stats.bySource).map(function (k) {
        var s = stats.bySource[k];
        return '<div class="stat-row"><span>' + esc(sourceLabel(k)) + '</span><span>' + s.joined + ' / ' + s.total + ' · ' + s.rate + '%</span></div>';
      }).join('');
      var lostHtml = Object.keys(stats.lost).map(function (k) {
        return '<div class="stat-row"><span>' + esc(T(LOST_KEYS[k] || 'crm.lostOther')) + '</span><span>' + stats.lost[k] + '</span></div>';
      }).join('') || '<p class="muted">—</p>';
      var staffHtml = Object.keys(stats.staff).map(function (k) {
        return '<div class="stat-row"><span>' + esc(k) + '</span><span>' + stats.staff[k] + '</span></div>';
      }).join('') || '<p class="muted">—</p>';

      el.innerHTML =
        '<div class="card"><h2>' + esc(T('crm.title')) + '</h2><p class="muted">' + esc(T('crm.subtitle')) + '</p>' +
        '<div class="toolbar"><input id="crm-search" type="search" placeholder="' + esc(T('crm.search')) + '" value="' + esc(state.query) + '">' +
        '<button class="btn primary" id="crm-add">' + esc(T('crm.add')) + '</button></div>' +
        '<div class="tabs">' + tabsHtml + '</div>' +
        '<div class="list">' + rowsHtml + '</div></div>' +
        '<div class="card"><h3>' + esc(T('crm.stats')) + '</h3>' +
        '<div class="stat-row"><span>' + esc(T('crm.conversion')) + '</span><span>' + stats.joined + ' / ' + stats.total + ' · ' + stats.rate + '%</span></div>' +
        '<h4>' + esc(T('crm.bySource')) + '</h4>' + bySourceHtml +
        '<h4>' + esc(T('crm.lostReasons')) + '</h4>' + lostHtml +
        '<h4>' + esc(T('crm.staffFollowups')) + '</h4>' + staffHtml + '</div>' +
        '<div class="card"><button class="btn" id="crm-templates-btn">' + esc(T('crm.templates')) + '</button> ' +
        '<button class="btn" id="crm-today-btn">' + esc(T('crm.messagesToday')) + '</button></div>';

      el.querySelectorAll('[data-tab]').forEach(function (b) {
        b.addEventListener('click', function () { state.tab = b.getAttribute('data-tab'); render(); });
      });
      var search = el.querySelector('#crm-search');
      if (search) search.addEventListener('input', function () { state.query = search.value; render(); });
      var addBtn = el.querySelector('#crm-add');
      if (addBtn) addBtn.addEventListener('click', function () { showForm(null); });
      el.querySelectorAll('.list-row').forEach(function (row) {
        row.addEventListener('click', function (ev) {
          if (ev.target.closest('a')) return;
          showDetail(row.getAttribute('data-id'));
        });
      });
      var tb = el.querySelector('#crm-templates-btn');
      if (tb) tb.addEventListener('click', showTemplates);
      var mb = el.querySelector('#crm-today-btn');
      if (mb) mb.addEventListener('click', showMessagesToday);
    }

    function fieldRow(label, inner) {
      return '<label class="field"><span>' + esc(label) + '</span>' + inner + '</label>';
    }

    async function showForm(existing) {
      var el = screenEl();
      var staffList = [];
      try { staffList = await call('listStaff') || []; } catch (e) { staffList = []; }
      var e = existing || {
        name: '', mobile: '', goal: '', services: [], source: 'walkin', temperature: 'Warm',
        followupDate: '', followupTime: '', trialBooked: false, trialDate: '',
        assignedStaff: '', notes: '', status: 'New', lostReason: ''
      };
      var services = ['Cardio', 'Weights', 'Personal Training', 'Zumba', 'Yoga', 'CrossFit', 'Steam', 'Diet'];
      var svcHtml = services.map(function (s) {
        var checked = (e.services || []).indexOf(s) >= 0 ? ' checked' : '';
        return '<label class="chip"><input type="checkbox" name="svc" value="' + esc(s) + '"' + checked + '> ' + esc(s) + '</label>';
      }).join('');
      var srcHtml = SOURCES.map(function (s) {
        return '<option value="' + s + '"' + (e.source === s ? ' selected' : '') + '>' + esc(sourceLabel(s)) + '</option>';
      }).join('');
      var stHtml = STATUSES.map(function (s) {
        return '<option value="' + esc(s) + '"' + (e.status === s ? ' selected' : '') + '>' + esc(statusLabel(s)) + '</option>';
      }).join('');
      var lostHtml = LOST_REASONS.map(function (r) {
        return '<option value="' + r + '"' + (e.lostReason === r ? ' selected' : '') + '>' + esc(T(LOST_KEYS[r])) + '</option>';
      }).join('');
      var staffHtml = '<option value="">—</option>' + staffList.map(function (s) {
        var name = typeof s === 'string' ? s : (s.name || s.id || '');
        return '<option value="' + esc(name) + '"' + (e.assignedStaff === name ? ' selected' : '') + '>' + esc(name) + '</option>';
      }).join('');

      el.innerHTML = '<div class="card"><h2>' + esc(T(existing ? 'crm.edit' : 'crm.add')) + '</h2>' +
        '<form id="crm-form">' +
        fieldRow(T('crm.name'), '<input name="name" required value="' + esc(e.name) + '">') +
        fieldRow(T('crm.mobile'), '<input name="mobile" inputmode="numeric" required value="' + esc(e.mobile) + '">') +
        fieldRow(T('crm.goal'), '<input name="goal" value="' + esc(e.goal) + '">') +
        '<div class="field"><span>' + esc(T('crm.services')) + '</span><div class="chips">' + svcHtml + '</div></div>' +
        fieldRow(T('crm.source'), '<select name="source">' + srcHtml + '</select>') +
        fieldRow(T('crm.temperature'), '<select name="temperature">' +
          ['Hot', 'Warm', 'Cold'].map(function (t) {
            return '<option' + (e.temperature === t ? ' selected' : '') + '>' + t + '</option>';
          }).join('') + '</select>') +
        fieldRow(T('crm.followupDate'), '<input type="date" name="followupDate" value="' + esc(e.followupDate || '') + '">') +
        fieldRow(T('crm.followupTime'), '<input type="time" name="followupTime" value="' + esc(e.followupTime || '') + '">') +
        '<label class="field check"><input type="checkbox" name="trialBooked"' + (e.trialBooked ? ' checked' : '') + '> ' + esc(T('crm.trialBooked')) + '</label>' +
        fieldRow(T('crm.trialDate'), '<input type="date" name="trialDate" value="' + esc(e.trialDate || '') + '">') +
        fieldRow(T('crm.staff'), '<select name="assignedStaff">' + staffHtml + '</select>') +
        fieldRow(T('crm.notes'), '<textarea name="notes">' + esc(e.notes) + '</textarea>') +
        fieldRow(T('crm.status'), '<select name="status">' + stHtml + '</select>') +
        fieldRow(T('crm.lostReason'), '<select name="lostReason"><option value="">—</option>' + lostHtml + '</select>') +
        '<div class="toolbar"><button type="submit" class="btn primary">' + esc(T('crm.save')) + '</button> ' +
        '<button type="button" class="btn" id="crm-form-cancel">' + esc(T('crm.cancel')) + '</button></div>' +
        '</form></div>';

      el.querySelector('#crm-form-cancel').addEventListener('click', render);
      el.querySelector('#crm-form').addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var fd = new FormData(ev.target);
        var data = {
          id: e.id || undefined,
          name: String(fd.get('name') || '').trim(),
          mobile: String(fd.get('mobile') || '').replace(/[\s-]/g, ''),
          goal: String(fd.get('goal') || '').trim(),
          services: Array.prototype.slice.call(ev.target.querySelectorAll('input[name="svc"]:checked')).map(function (c) { return c.value; }),
          source: fd.get('source'), temperature: fd.get('temperature'),
          followupDate: fd.get('followupDate') || '', followupTime: fd.get('followupTime') || '',
          trialBooked: !!fd.get('trialBooked'), trialDate: fd.get('trialDate') || '',
          assignedStaff: fd.get('assignedStaff') || '', notes: String(fd.get('notes') || '').trim(),
          status: fd.get('status'), lostReason: fd.get('lostReason') || ''
        };
        if (!data.name || !data.mobile) { toast(T('crm.required')); return; }
        if (!validMobile(data.mobile)) { toast(T('crm.invalidMobile')); return; }
        // Duplicate-mobile detection (new enquiry only).
        if (!data.id) {
          try {
            var dup = await call('findEnquiryByMobile', data.mobile);
            if (dup) {
              var merge = confirm(T('crm.duplicate') + '\n' + T('crm.duplicateText') + '\n' + dup.name + ' · ' + dup.mobile);
              if (merge) {
                await call('mergeEnquiries', dup.id, null);
                data.id = dup.id;
              }
            }
          } catch (err) { /* duplicate check is best-effort; save continues */ }
        }
        try {
          await call('saveEnquiry', data);
          toast(T('crm.saved'));
          render(true); // force fresh data — the list just changed
        } catch (err) { toast(T('crm.storeMissing')); }
      });
    }

    async function showDetail(id) {
      var el = screenEl();
      var list = [];
      try { list = await call('listEnquiries', 'all') || []; } catch (e) { list = []; }
      var e = list.find(function (x) { return String(x.id) === String(id); });
      if (!e) { render(); return; }
      el.innerHTML = '<div class="card"><h2>' + esc(e.name || '') + '</h2>' +
        '<p>' + esc(e.mobile || '') + ' · ' + esc(statusLabel(e.status)) + ' · ' + esc(tempLabel(e.temperature)) + '</p>' +
        '<dl class="detail">' +
        '<dt>' + esc(T('crm.goal')) + '</dt><dd>' + esc(e.goal || '—') + '</dd>' +
        '<dt>' + esc(T('crm.services')) + '</dt><dd>' + esc((e.services || []).join(', ') || '—') + '</dd>' +
        '<dt>' + esc(T('crm.source')) + '</dt><dd>' + esc(sourceLabel(e.source)) + '</dd>' +
        '<dt>' + esc(T('crm.followupDate')) + '</dt><dd>' + esc(fmtDate(e.followupDate) || '—') + ' ' + esc(e.followupTime || '') + '</dd>' +
        '<dt>' + esc(T('crm.trialBooked')) + '</dt><dd>' + (e.trialBooked ? esc(fmtDate(e.trialDate) || '✓') : '—') + '</dd>' +
        '<dt>' + esc(T('crm.staff')) + '</dt><dd>' + esc(e.assignedStaff || '—') + '</dd>' +
        '<dt>' + esc(T('crm.notes')) + '</dt><dd>' + esc(e.notes || '—') + '</dd>' +
        (e.status === 'Lost' ? '<dt>' + esc(T('crm.lostReason')) + '</dt><dd>' + esc(T(LOST_KEYS[e.lostReason] || 'crm.lostOther')) + '</dd>' : '') +
        '</dl>' +
        '<div class="toolbar">' +
        '<a class="btn primary" href="tel:' + esc(String(e.mobile || '').replace(/\D/g, '')) + '">' + esc(T('crm.call')) + '</a> ' +
        '<button class="btn" id="crm-detail-edit">' + esc(T('crm.edit')) + '</button> ' +
        (e.status !== 'Joined' ? '<button class="btn primary" id="crm-detail-convert">' + esc(T('crm.convert')) + '</button> ' : '') +
        '<button class="btn" id="crm-detail-back">' + esc(T('crm.back')) + '</button></div></div>';

      el.querySelector('#crm-detail-back').addEventListener('click', render);
      el.querySelector('#crm-detail-edit').addEventListener('click', function () { showForm(e); });
      var cv = el.querySelector('#crm-detail-convert');
      if (cv) cv.addEventListener('click', async function () {
        if (!confirm(T('crm.convertConfirm'))) return;
        try {
          await call('convertEnquiry', e.id);
          toast(T('crm.converted'));
          render(true); // force fresh data — the list just changed
        } catch (err) { toast(T('crm.storeMissing')); }
      });
    }

    async function showTemplates() {
      var el = screenEl();
      var templates = await loadTemplates();
      var l = lang();
      var sections = TEMPLATE_TYPES.map(function (type) {
        return '<div class="card"><h3>' + esc(T(TEMPLATE_LABEL_KEYS[type])) + '</h3>' +
          '<p class="muted">' + esc(T('crm.templatesNote')) + '</p>' +
          ['mr', 'hi', 'en'].map(function (lg) {
            return '<label class="field"><span>' + esc(lg === 'mr' ? 'मराठी' : lg === 'hi' ? 'हिन्दी' : 'English') + '</span>' +
              '<textarea data-type="' + type + '" data-lang="' + lg + '">' + esc(templates[type][lg]) + '</textarea></label>';
          }).join('') +
          '<button class="btn primary" data-save-tpl="' + type + '">' + esc(T('crm.save')) + '</button></div>';
      }).join('');
      el.innerHTML = '<div class="card"><h2>' + esc(T('crm.templates')) + '</h2>' +
        '<p class="muted">' + esc(T('crm.tapToSend')) + '</p>' +
        '<button class="btn" id="crm-tpl-back">' + esc(T('crm.back')) + '</button></div>' + sections;
      el.querySelector('#crm-tpl-back').addEventListener('click', render);
      el.querySelectorAll('[data-save-tpl]').forEach(function (b) {
        b.addEventListener('click', async function () {
          var type = b.getAttribute('data-save-tpl');
          var ok = true;
          var jobs = ['mr', 'hi', 'en'].map(function (lg) {
            var ta = el.querySelector('textarea[data-type="' + type + '"][data-lang="' + lg + '"]');
            state.templates[type][lg] = ta ? ta.value : state.templates[type][lg];
            return call('saveTemplate', { type: type, lang: lg, text: state.templates[type][lg] }).catch(function () { ok = false; });
          });
          await Promise.all(jobs);
          toast(ok ? T('crm.templateSaved') : T('crm.storeMissing'));
        });
      });
    }

    async function showMessagesToday() {
      var el = screenEl();
      var msgs = [];
      try { msgs = await call('listMessagesToday') || []; } catch (e) { msgs = []; }
      var templates = await loadTemplates();
      var l = lang();
      var gymName = '';
      try {
        var g = (window.App && typeof window.App.getGym === 'function') ? await window.App.getGym() : null;
        gymName = (g && g.name) || '';
      } catch (e) { gymName = ''; }
      var rows = msgs.length ? msgs.map(function (m, i) {
        var tpl = (templates[m.type] && templates[m.type][l]) || (templates[m.type] && templates[m.type].en) || '';
        var text = fillTemplate(tpl, {
          name: m.name || '', amount: m.amountPaise != null ? String(Math.round(m.amountPaise / 100)) : '',
          date: fmtDate(m.date) || '', gym: gymName
        });
        var link = waLink(m.mobile, text);
        return '<div class="list-row"><div><strong>' + esc(m.name || '') + '</strong><br>' +
          '<span class="muted">' + esc(T(TEMPLATE_LABEL_KEYS[m.type] || 'crm.tplFollowup')) + ' · ' + esc(fmtDate(m.date) || '') + '</span><br>' +
          '<span>' + esc(text) + '</span></div>' +
          '<div class="row-actions"><a class="btn primary small" target="_blank" rel="noopener" href="' + esc(link) + '" data-msg="' + i + '">' + esc(T('crm.send')) + '</a></div></div>';
      }).join('') : '<p class="muted">' + esc(T('crm.noMessages')) + '</p>';
      el.innerHTML = '<div class="card"><h2>' + esc(T('crm.messagesToday')) + '</h2>' +
        '<p class="muted">' + esc(T('crm.tapToSend')) + '</p>' +
        '<div class="list">' + rows + '</div>' +
        '<button class="btn" id="crm-msg-back">' + esc(T('crm.back')) + '</button></div>';
      el.querySelector('#crm-msg-back').addEventListener('click', render);
      el.querySelectorAll('[data-msg]').forEach(function (a) {
        a.addEventListener('click', function () {
          var m = msgs[Number(a.getAttribute('data-msg'))];
          if (!m) return;
          call('logMessage', {
            type: m.type, name: m.name, mobile: m.mobile,
            status: 'sent', // the tap IS the send (Phase 1 is tap-to-send)
            sentAt: new Date().toISOString(), channel: 'whatsapp-tap-to-send'
          }).catch(function () { /* log is best-effort */ });
        });
      });
    }

    window.CRM = {
      render: render, showForm: showForm, showDetail: showDetail,
      showTemplates: showTemplates, showMessagesToday: showMessagesToday,
      templates: DEFAULT_TEMPLATES, templateTypes: TEMPLATE_TYPES,
      fillTemplate: fillTemplate, waLink: waLink, conversionStats: conversionStats,
      tabFilter: tabFilter, _pure: pure
    };
    window.Screens = window.Screens || {};
    window.Screens.crm = function () { render(); };
  }

  /* node export for tests */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = pure;
  }
})();
