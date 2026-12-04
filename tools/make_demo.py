import json, os, shutil
H = "/tmp/demo"
shutil.rmtree(H, ignore_errors=True); os.makedirs(H + "/lectures"); os.makedirs(H + "/tmp")
AUDIO = "/tmp/fk/long.mp3"
def w(p, d): json.dump(d, open(p, "w"), ensure_ascii=False, indent=1)

MAIN = "a1000000-0000-4000-8000-000000000001"
EN = {
 "title": "Linked lists and stacks",
 "summary": "The lecture introduced the linked list as the alternative to arrays when you insert and delete in the middle often. Each node stores a value and a pointer to the next node, so adding at the head is O(1) while reaching the k-th element is O(n). The second half built a stack on top of a linked list and used it to check balanced parentheses, which the lecturer said will be on the exam.",
 "key_points": [
  "A node holds a value and a pointer to the next node; the list keeps only a pointer to the head",
  "Insert and delete at the head take O(1); access by index takes O(n)",
  "Exam: checking balanced parentheses with a stack, including the empty-stack edge case",
  "A stack is LIFO: push and pop happen at the same end, both in O(1)",
  "Exam: compare array vs. linked list for insert, delete and access",
  "Always handle the empty list before following head.next"],
 "topics": [
  {"time": "0:04:10", "title": "Why arrays are not enough", "notes": "Inserting in the middle of an array shifts every element after it, O(n). Resizing a full array copies everything."},
  {"time": "0:18:35", "title": "Nodes and pointers", "notes": "A node is a small object with value and next. The last node points to null. Drawing boxes and arrows helps you avoid losing the rest of the list."},
  {"time": "0:31:50", "title": "Insert and delete", "notes": "To insert after a node: point the new node at node.next first, then update node.next. Doing it in the other order loses the list."},
  {"time": "0:47:05", "title": "The stack", "notes": "LIFO, like a pile of plates. push, pop and peek all work on the top. A linked list gives a stack with no resizing."},
  {"time": "1:05:20", "title": "Balanced parentheses", "notes": "Push every opening bracket, pop on every closing one and compare. The string is balanced only if every pair matches and the stack is empty at the end."}],
 "terms": [
  {"term": "Node", "explanation": "One element of the list: a value and a pointer to the next node", "time": "0:18:35"},
  {"term": "Head", "explanation": "Pointer to the first node; the only entry point into the list", "time": "0:20:10"},
  {"term": "LIFO", "explanation": "Last in, first out: the newest item leaves first", "time": "0:48:20"},
  {"term": "push / pop", "explanation": "Add an item to the top of the stack / remove the top item", "time": "0:50:02"},
  {"term": "Underflow", "explanation": "Calling pop on an empty stack", "time": "1:12:45"}],
 "questions": [
  {"kind": "multiple", "question": "What is the running time of inserting at the head of a linked list?", "options": ["O(1)", "O(log n)", "O(n)", "O(n²)"], "answer": "O(1)", "explanation": "Only the new node's next and the head pointer change, whatever the list's length.", "time": "0:33:12"},
  {"kind": "multiple", "question": "Which order of steps inserts a node after p without losing the list?", "options": ["p.next = new, then new.next = p.next", "new.next = p.next, then p.next = new", "Both orders work", "Neither, you must traverse from head"], "answer": "new.next = p.next, then p.next = new", "explanation": "If p.next is overwritten first, the rest of the list is no longer reachable.", "time": "0:35:40"},
  {"kind": "multiple", "question": "After checking \"(()\" with a stack, what tells you it is unbalanced?", "options": ["A pop on an empty stack", "The stack is not empty at the end", "A mismatched pair", "The string length is odd"], "answer": "The stack is not empty at the end", "explanation": "One opening bracket is left over, so the stack still holds it after the scan.", "time": "1:08:30"},
  {"kind": "open", "question": "Explain why a stack built on a linked list never needs resizing.", "answer": "Each push allocates one new node", "explanation": "Memory grows one node at a time, so there is no fixed capacity to copy into a larger array.", "time": "0:58:15"},
  {"kind": "multiple", "question": "Which structure gives O(1) access to the k-th element?", "options": ["Array", "Singly linked list", "Stack", "None of them"], "answer": "Array", "explanation": "An array computes the address directly; a list has to walk k nodes.", "time": "0:12:05"}],
 "audio_issues": "", "lang": "en"}

HE = {**EN, "lang": "he",
 "summary": "ההרצאה הציגה את הרשימה המקושרת (Linked list) כחלופה למערך כשמכניסים ומוחקים באמצע לעיתים קרובות. כל צומת שומר ערך ומצביע לצומת הבא, ולכן הוספה בראש הרשימה היא O(1) בעוד שהגעה לאיבר ה-k היא O(n). בחצי השני נבנתה מחסנית (Stack) מעל רשימה מקושרת ושימשה לבדיקת סוגריים מאוזנים, והמרצה אמר שזה יופיע במבחן.",
 "key_points": [
  "צומת מחזיק ערך ומצביע לצומת הבא; הרשימה שומרת רק מצביע לראש (head)",
  "הכנסה ומחיקה בראש הרשימה הן O(1); גישה לפי אינדקס היא O(n)",
  "Exam: בדיקת סוגריים מאוזנים בעזרת מחסנית, כולל המקרה של מחסנית ריקה",
  "מחסנית היא LIFO: push ו-pop מתבצעים באותו קצה, שניהם ב-O(1)",
  "Exam: השוואה בין מערך לרשימה מקושרת בהכנסה, מחיקה וגישה",
  "תמיד לטפל ברשימה ריקה לפני שניגשים ל-head.next"],
 "topics": [
  {"time": "0:04:10", "title": "למה מערך לא מספיק", "notes": "הכנסה באמצע מערך מזיזה את כל האיברים שאחריה, O(n). הגדלת מערך מלא מעתיקה את הכול."},
  {"time": "0:18:35", "title": "צמתים ומצביעים", "notes": "צומת הוא אובייקט קטן עם value ו-next. הצומת האחרון מצביע ל-null. ציור של קופסאות וחצים עוזר לא לאבד את המשך הרשימה."},
  {"time": "0:31:50", "title": "הכנסה ומחיקה", "notes": "כדי להכניס אחרי צומת: קודם מכוונים את הצומת החדש ל-node.next, ורק אז מעדכנים את node.next. בסדר ההפוך הרשימה הולכת לאיבוד."},
  {"time": "0:47:05", "title": "המחסנית", "notes": "LIFO, כמו ערימת צלחות. push, pop ו-peek עובדים כולם על הראש. רשימה מקושרת נותנת מחסנית בלי צורך בהגדלה."},
  {"time": "1:05:20", "title": "סוגריים מאוזנים", "notes": "דוחפים כל סוגר פותח, ושולפים בכל סוגר סוגר ומשווים. המחרוזת מאוזנת רק אם כל זוג מתאים והמחסנית ריקה בסוף."}],
 "terms": [
  {"term": "Node (צומת)", "explanation": "איבר אחד ברשימה: ערך ומצביע לצומת הבא", "time": "0:18:35"},
  {"term": "Head (ראש)", "explanation": "מצביע לצומת הראשון; נקודת הכניסה היחידה לרשימה", "time": "0:20:10"},
  {"term": "LIFO", "explanation": "נכנס אחרון, יוצא ראשון", "time": "0:48:20"},
  {"term": "push / pop", "explanation": "הוספת איבר לראש המחסנית / הוצאת האיבר העליון", "time": "0:50:02"},
  {"term": "Underflow", "explanation": "קריאה ל-pop על מחסנית ריקה", "time": "1:12:45"}],
 "questions": [
  {**EN["questions"][0], "question": "מה זמן הריצה של הכנסה לראש רשימה מקושרת?", "explanation": "משתנים רק ה-next של הצומת החדש ומצביע הראש, בלי קשר לאורך הרשימה."},
  {**EN["questions"][1], "question": "באיזה סדר מכניסים צומת אחרי p בלי לאבד את הרשימה?", "explanation": "אם דורסים קודם את p.next, שאר הרשימה כבר לא נגיש."},
  {**EN["questions"][2], "question": "אחרי בדיקת \"(()\" עם מחסנית, מה מראה שהיא לא מאוזנת?", "options": ["pop על מחסנית ריקה", "המחסנית לא ריקה בסוף", "זוג שלא מתאים", "אורך המחרוזת אי-זוגי"], "answer": "המחסנית לא ריקה בסוף", "explanation": "נשאר סוגר פותח אחד, ולכן הוא עדיין במחסנית בסוף הסריקה."},
  {**EN["questions"][3], "question": "הסבירו למה מחסנית שבנויה על רשימה מקושרת לא צריכה הגדלה.", "answer": "כל push מקצה צומת חדש אחד", "explanation": "הזיכרון גדל צומת אחד בכל פעם, כך שאין קיבולת קבועה שצריך להעתיק למערך גדול יותר."},
  {**EN["questions"][4], "question": "איזה מבנה נותן גישה ב-O(1) לאיבר ה-k?", "options": ["מערך", "רשימה מקושרת", "מחסנית", "אף אחד מהם"], "answer": "מערך", "explanation": "מערך מחשב את הכתובת ישירות; ברשימה צריך לעבור k צמתים."}]}

AR = {**EN, "lang": "ar",
 "summary": "قدّمت المحاضرة القائمة المترابطة (Linked list) كبديل للمصفوفة عندما نُدخل ونحذف في الوسط كثيرًا. كل عقدة تحفظ قيمة ومؤشرًا إلى العقدة التالية، لذلك الإضافة في رأس القائمة O(1) بينما الوصول إلى العنصر رقم k هو O(n). في النصف الثاني بُنيت المكدّس (Stack) فوق قائمة مترابطة واستُخدم لفحص توازن الأقواس، وقال المحاضر إن هذا سيأتي في الامتحان.",
 "key_points": [
  "العقدة تحمل قيمة ومؤشرًا إلى العقدة التالية؛ القائمة تحفظ مؤشرًا إلى الرأس (head) فقط",
  "الإدخال والحذف في الرأس O(1)؛ الوصول حسب الفهرس O(n)",
  "Exam: فحص توازن الأقواس بالمكدّس، مع حالة المكدّس الفارغ",
  "المكدّس LIFO: يتم push و-pop من نفس الطرف، وكلاهما O(1)",
  "Exam: مقارنة المصفوفة بالقائمة المترابطة في الإدخال والحذف والوصول",
  "تعامل دائمًا مع القائمة الفارغة قبل الوصول إلى head.next"],
 "topics": [
  {"time": "0:04:10", "title": "لماذا لا تكفي المصفوفة", "notes": "الإدخال في وسط المصفوفة يزيح كل العناصر بعده، O(n). وتكبير مصفوفة ممتلئة ينسخ كل شيء."},
  {"time": "0:18:35", "title": "العقد والمؤشرات", "notes": "العقدة كائن صغير فيه value و-next. العقدة الأخيرة تشير إلى null. رسم الصناديق والأسهم يساعد على عدم فقدان بقية القائمة."},
  {"time": "0:31:50", "title": "الإدخال والحذف", "notes": "للإدخال بعد عقدة: نوجّه العقدة الجديدة أولًا إلى node.next، ثم نحدّث node.next. بالترتيب المعاكس تضيع القائمة."},
  {"time": "0:47:05", "title": "المكدّس", "notes": "LIFO مثل كومة الصحون. push و-pop و-peek تعمل كلها على القمة. القائمة المترابطة تعطي مكدّسًا بلا حاجة للتكبير."},
  {"time": "1:05:20", "title": "توازن الأقواس", "notes": "ندفع كل قوس فاتح، ونسحب عند كل قوس مغلق ونقارن. السلسلة متوازنة فقط إذا تطابق كل زوج وكان المكدّس فارغًا في النهاية."}],
 "terms": [
  {"term": "Node (عقدة)", "explanation": "عنصر واحد في القائمة: قيمة ومؤشر إلى العقدة التالية", "time": "0:18:35"},
  {"term": "Head (الرأس)", "explanation": "مؤشر إلى العقدة الأولى؛ نقطة الدخول الوحيدة إلى القائمة", "time": "0:20:10"},
  {"term": "LIFO", "explanation": "الداخل أخيرًا يخرج أولًا", "time": "0:48:20"},
  {"term": "push / pop", "explanation": "إضافة عنصر إلى قمة المكدّس / إزالة العنصر العلوي", "time": "0:50:02"},
  {"term": "Underflow", "explanation": "استدعاء pop على مكدّس فارغ", "time": "1:12:45"}],
 "questions": [
  {**EN["questions"][0], "question": "ما زمن تشغيل الإدخال في رأس قائمة مترابطة؟", "explanation": "يتغير فقط next للعقدة الجديدة ومؤشر الرأس، مهما كان طول القائمة."},
  {**EN["questions"][1], "question": "بأي ترتيب نُدخل عقدة بعد p دون أن نفقد القائمة؟", "explanation": "إذا كُتب p.next أولًا، لا يعود باقي القائمة قابلًا للوصول."},
  {**EN["questions"][2], "question": "بعد فحص \"(()\" بالمكدّس، ما الذي يبيّن أنها غير متوازنة؟", "options": ["pop على مكدّس فارغ", "المكدّس ليس فارغًا في النهاية", "زوج غير متطابق", "طول السلسلة فردي"], "answer": "المكدّس ليس فارغًا في النهاية", "explanation": "يبقى قوس فاتح واحد، فيظل في المكدّس بعد انتهاء الفحص."},
  {**EN["questions"][3], "question": "اشرح لماذا لا يحتاج المكدّس المبني على قائمة مترابطة إلى تكبير.", "answer": "كل push يحجز عقدة جديدة واحدة", "explanation": "تنمو الذاكرة عقدة واحدة في كل مرة، فلا توجد سعة ثابتة يجب نسخها إلى مصفوفة أكبر."},
  {**EN["questions"][4], "question": "أي بنية تعطي وصولًا بـ O(1) إلى العنصر رقم k؟", "options": ["المصفوفة", "القائمة المترابطة", "المكدّس", "لا شيء منها"], "answer": "المصفوفة", "explanation": "المصفوفة تحسب العنوان مباشرة؛ أما القائمة فتمرّ على k عقد."}]}

def lecture(id, title, course, dur, created, notes, extra=None):
    d = f"{H}/lectures/{id}"; os.makedirs(d)
    w(d + "/meta.json", {"id": id, "title": title, "course": course, "duration": dur, "status": "ready", "stage": "", "error": "",
       "notesLang": "en", "createdAt": created, "updatedAt": created})
    w(d + "/notes.json", notes); shutil.copy(AUDIO, d + "/audio.mp3")
    for k, v in (extra or {}).items(): w(f"{d}/{k}", v)

def small(title, summary, topics, kp):
    return {"title": title, "summary": summary, "key_points": kp, "topics": [{"time": t, "title": a, "notes": b} for t, a, b in topics],
            "terms": [], "questions": [], "audio_issues": "", "lang": "en"}

lecture(MAIN, "Linked lists and stacks", "Data Structures", 5520, "2026-12-03T08:30:00.000Z", EN, {
  "notes-he.json": HE, "notes-ar.json": AR,
  "chat.json": [
   {"role": "user", "text": "What will probably be on the exam?"},
   {"role": "model", "text": "Two things were marked for the exam. First, checking balanced parentheses with a stack, including what happens when you pop from an empty stack [1:05:20]. Second, comparing an array and a linked list for insert, delete and access [0:12:05]. The lecturer also repeated that you must handle the empty list before using head.next [0:38:50]."},
   {"role": "user", "text": "Explain the parentheses check simply"},
   {"role": "model", "text": "Read the string from left to right. Every opening bracket goes on the stack. Every closing bracket must match the bracket on top, which you pop [1:05:20]. If you try to pop an empty stack, or anything is left on the stack at the end, the string is not balanced [1:08:30]."}]})
lecture("a1000000-0000-4000-8000-000000000002", "Queues and circular buffers", "Data Structures", 5100, "2026-12-01T08:30:00.000Z",
  small("Queues and circular buffers", "FIFO queues, built with a linked list and with a circular array.", [("0:06:00", "FIFO", "First in, first out."), ("0:40:00", "Circular buffer", "head and tail wrap around with modulo.")], ["A queue is FIFO", "Exam: circular buffer full vs. empty"]))
lecture("a1000000-0000-4000-8000-000000000003", "Binary search trees", "Data Structures", 5340, "2026-11-26T08:30:00.000Z",
  small("Binary search trees", "BST property, search, insert and the three cases of delete.", [("0:10:00", "The BST property", "Left smaller, right larger."), ("0:55:00", "Delete", "Leaf, one child, two children.")], ["Search is O(h)", "Exam: delete with two children"]))
lecture("a1000000-0000-4000-8000-000000000004", "Proof by induction", "Discrete Math", 4980, "2026-11-24T12:00:00.000Z",
  small("Proof by induction", "Base case, induction step and strong induction.", [("0:05:00", "Base case", "Show it for n = 1."), ("0:30:00", "The step", "Assume for n, prove for n+1.")], ["Always state the induction hypothesis"]))

w(H + "/chat.json", [
  {"role": "user", "text": "Which lecture explained stacks?"},
  {"role": "model", "text": "Stacks were covered in Linked lists and stacks, starting with the LIFO idea [L1 0:47:05] and then the balanced-parentheses example that will be on the exam [L1 1:05:20]. Queues, the FIFO counterpart, came in the next lecture [L2 0:06:00].",
   "refs": {"L1": {"id": MAIN, "title": "Linked lists and stacks"}, "L2": {"id": "a1000000-0000-4000-8000-000000000002", "title": "Queues and circular buffers"}}},
  {"role": "user", "text": "What should I study for Thursday's exam?"},
  {"role": "model", "text": "Three topics were marked for the exam: the balanced-parentheses check with a stack [L1 1:05:20], array vs. linked list running times [L1 0:12:05], and deleting a node with two children from a binary search tree [L3 0:55:00]. Start with the parentheses one, since it was repeated twice.",
   "refs": {"L1": {"id": MAIN, "title": "Linked lists and stacks"}, "L3": {"id": "a1000000-0000-4000-8000-000000000003", "title": "Binary search trees"}}}])
cfg = json.load(open("/tmp/mh/config.json")); cfg.update({"notesLang": "en", "prefs": {"promoHidden": False}})
w(H + "/config.json", cfg)
print("ok")
