/** Word decks and short stories for the student Vocabulary and Comprehension sections. */

export type LearnLevel = 'Pre-A1' | 'A1' | 'A2';

export interface VocabWord {
  en: string;
  vi: string;
  emoji: string;
  example: string;
}

export interface VocabDeck {
  id: string;
  level: LearnLevel;
  titleEn: string;
  titleVi: string;
  emoji: string;
  words: VocabWord[];
}

export const VOCAB_DECKS: VocabDeck[] = [
  {
    id: 'animals', level: 'Pre-A1', titleEn: 'Animals', titleVi: 'Con vật', emoji: '🐘',
    words: [
      { en: 'cat', vi: 'con mèo', emoji: '🐱', example: 'The cat is sleeping.' },
      { en: 'dog', vi: 'con chó', emoji: '🐶', example: 'My dog can run fast.' },
      { en: 'bird', vi: 'con chim', emoji: '🐦', example: 'A bird is singing.' },
      { en: 'fish', vi: 'con cá', emoji: '🐟', example: 'The fish swims in the water.' },
      { en: 'elephant', vi: 'con voi', emoji: '🐘', example: 'The elephant is very big.' },
      { en: 'monkey', vi: 'con khỉ', emoji: '🐒', example: 'The monkey likes bananas.' },
      { en: 'rabbit', vi: 'con thỏ', emoji: '🐰', example: 'The rabbit can jump.' },
      { en: 'duck', vi: 'con vịt', emoji: '🦆', example: 'The duck says quack.' },
    ],
  },
  {
    id: 'colours', level: 'Pre-A1', titleEn: 'Colours', titleVi: 'Màu sắc', emoji: '🎨',
    words: [
      { en: 'red', vi: 'màu đỏ', emoji: '🔴', example: 'The apple is red.' },
      { en: 'blue', vi: 'màu xanh dương', emoji: '🔵', example: 'The sky is blue.' },
      { en: 'yellow', vi: 'màu vàng', emoji: '🟡', example: 'The sun is yellow.' },
      { en: 'green', vi: 'màu xanh lá', emoji: '🟢', example: 'The grass is green.' },
      { en: 'orange', vi: 'màu cam', emoji: '🟠', example: 'I have an orange pencil.' },
      { en: 'purple', vi: 'màu tím', emoji: '🟣', example: 'Her dress is purple.' },
      { en: 'black', vi: 'màu đen', emoji: '⚫', example: 'My shoes are black.' },
      { en: 'white', vi: 'màu trắng', emoji: '⚪', example: 'Snow is white.' },
    ],
  },
  {
    id: 'family', level: 'Pre-A1', titleEn: 'My family', titleVi: 'Gia đình', emoji: '👨‍👩‍👧',
    words: [
      { en: 'mother', vi: 'mẹ', emoji: '👩', example: 'My mother cooks dinner.' },
      { en: 'father', vi: 'bố', emoji: '👨', example: 'My father reads books.' },
      { en: 'sister', vi: 'chị / em gái', emoji: '👧', example: 'My sister likes music.' },
      { en: 'brother', vi: 'anh / em trai', emoji: '👦', example: 'My brother plays football.' },
      { en: 'grandma', vi: 'bà', emoji: '👵', example: 'Grandma tells stories.' },
      { en: 'grandpa', vi: 'ông', emoji: '👴', example: 'Grandpa has a garden.' },
      { en: 'baby', vi: 'em bé', emoji: '👶', example: 'The baby is laughing.' },
      { en: 'family', vi: 'gia đình', emoji: '🏠', example: 'I love my family.' },
    ],
  },
  {
    id: 'food', level: 'A1', titleEn: 'Food and drinks', titleVi: 'Đồ ăn, thức uống', emoji: '🍜',
    words: [
      { en: 'rice', vi: 'cơm', emoji: '🍚', example: 'We eat rice every day.' },
      { en: 'noodles', vi: 'mì / phở', emoji: '🍜', example: 'I like noodles for breakfast.' },
      { en: 'bread', vi: 'bánh mì', emoji: '🍞', example: 'She buys bread at the bakery.' },
      { en: 'milk', vi: 'sữa', emoji: '🥛', example: 'Milk makes my bones strong.' },
      { en: 'juice', vi: 'nước ép', emoji: '🧃', example: 'Can I have some orange juice?' },
      { en: 'vegetables', vi: 'rau củ', emoji: '🥦', example: 'Vegetables are good for you.' },
      { en: 'banana', vi: 'quả chuối', emoji: '🍌', example: 'The banana is sweet.' },
      { en: 'egg', vi: 'quả trứng', emoji: '🥚', example: 'He has an egg for lunch.' },
    ],
  },
  {
    id: 'feelings', level: 'A1', titleEn: 'Feelings', titleVi: 'Cảm xúc', emoji: '😊',
    words: [
      { en: 'happy', vi: 'vui vẻ', emoji: '😊', example: 'I am happy when I play with friends.' },
      { en: 'sad', vi: 'buồn', emoji: '😢', example: 'He feels sad when it rains.' },
      { en: 'angry', vi: 'tức giận', emoji: '😠', example: 'Take a deep breath when you are angry.' },
      { en: 'scared', vi: 'sợ hãi', emoji: '😨', example: 'The kitten is scared of the dog.' },
      { en: 'excited', vi: 'háo hức', emoji: '🤩', example: 'We are excited about the trip.' },
      { en: 'tired', vi: 'mệt', emoji: '😴', example: 'I am tired after swimming.' },
      { en: 'proud', vi: 'tự hào', emoji: '🥹', example: 'I am proud of my drawing.' },
      { en: 'kind', vi: 'tốt bụng', emoji: '🤝', example: 'Be kind to your friends.' },
    ],
  },
  {
    id: 'music', level: 'A1', titleEn: 'Music and the stage', titleVi: 'Âm nhạc & sân khấu', emoji: '🎵',
    words: [
      { en: 'song', vi: 'bài hát', emoji: '🎵', example: 'Let’s sing a song together.' },
      { en: 'drum', vi: 'cái trống', emoji: '🥁', example: 'He plays the drum loudly.' },
      { en: 'piano', vi: 'đàn piano', emoji: '🎹', example: 'She practises the piano every day.' },
      { en: 'guitar', vi: 'đàn ghi-ta', emoji: '🎸', example: 'My teacher plays the guitar.' },
      { en: 'microphone', vi: 'micrô', emoji: '🎤', example: 'Hold the microphone and speak clearly.' },
      { en: 'audience', vi: 'khán giả', emoji: '👏', example: 'The audience is clapping.' },
      { en: 'dance', vi: 'nhảy múa', emoji: '💃', example: 'We dance to the music.' },
      { en: 'stage', vi: 'sân khấu', emoji: '🎭', example: 'The children stand on the stage.' },
    ],
  },
  {
    id: 'nature', level: 'A2', titleEn: 'Nature and weather', titleVi: 'Thiên nhiên & thời tiết', emoji: '🌳',
    words: [
      { en: 'forest', vi: 'khu rừng', emoji: '🌲', example: 'Many animals live in the forest.' },
      { en: 'river', vi: 'dòng sông', emoji: '🏞️', example: 'The river flows to the sea.' },
      { en: 'mountain', vi: 'ngọn núi', emoji: '⛰️', example: 'We climbed a high mountain.' },
      { en: 'rainbow', vi: 'cầu vồng', emoji: '🌈', example: 'After the rain we saw a rainbow.' },
      { en: 'storm', vi: 'cơn bão', emoji: '⛈️', example: 'Stay inside during a storm.' },
      { en: 'season', vi: 'mùa', emoji: '🍂', example: 'Autumn is my favourite season.' },
      { en: 'island', vi: 'hòn đảo', emoji: '🏝️', example: 'Phú Quốc is a beautiful island.' },
      { en: 'protect', vi: 'bảo vệ', emoji: '🛡️', example: 'We must protect the trees.' },
    ],
  },
  {
    id: 'school', level: 'A2', titleEn: 'Learning together', titleVi: 'Cùng nhau học', emoji: '📚',
    words: [
      { en: 'explore', vi: 'khám phá', emoji: '🔍', example: 'We explore the garden to find insects.' },
      { en: 'imagine', vi: 'tưởng tượng', emoji: '💭', example: 'Imagine you can fly.' },
      { en: 'share', vi: 'chia sẻ', emoji: '🤲', example: 'Please share the crayons.' },
      { en: 'listen', vi: 'lắng nghe', emoji: '👂', example: 'Listen carefully to the story.' },
      { en: 'question', vi: 'câu hỏi', emoji: '❓', example: 'Do you have a question?' },
      { en: 'answer', vi: 'câu trả lời', emoji: '💡', example: 'Your answer is correct!' },
      { en: 'team', vi: 'đội / nhóm', emoji: '🧑‍🤝‍🧑', example: 'Our team built a tall tower.' },
      { en: 'practise', vi: 'luyện tập', emoji: '🔁', example: 'Practise a little every day.' },
    ],
  },
];

export interface StoryQuestion {
  qEn: string;
  qVi: string;
  options: string[];
  answer: number;
}

export interface Story {
  id: string;
  level: LearnLevel;
  titleEn: string;
  titleVi: string;
  emoji: string;
  text: string[];
  glossary: Array<[string, string]>;
  questions: StoryQuestion[];
}

export const STORIES: Story[] = [
  {
    id: 'lan-kite', level: 'Pre-A1', titleEn: 'Lan’s red kite', titleVi: 'Con diều đỏ của Lan', emoji: '🪁',
    text: [
      'Lan has a red kite.',
      'It is windy today. Lan goes to the park with her dad.',
      'The kite flies up, up, up! It is high in the blue sky.',
      'Lan is very happy.',
    ],
    glossary: [['kite', 'con diều'], ['windy', 'có gió'], ['high', 'cao']],
    questions: [
      { qEn: 'What colour is the kite?', qVi: 'Con diều màu gì?', options: ['blue', 'red', 'green'], answer: 1 },
      { qEn: 'Who goes to the park with Lan?', qVi: 'Ai đi công viên cùng Lan?', options: ['her mum', 'her dad', 'her friend'], answer: 1 },
      { qEn: 'How does Lan feel?', qVi: 'Lan cảm thấy thế nào?', options: ['happy', 'sad', 'tired'], answer: 0 },
    ],
  },
  {
    id: 'milo-cat', level: 'Pre-A1', titleEn: 'Where is Milo?', titleVi: 'Milo đâu rồi?', emoji: '🐱',
    text: [
      'Minh has a little cat. Its name is Milo.',
      'Minh looks under the bed. No Milo.',
      'He looks in the kitchen. No Milo.',
      'Then he hears “Meow!” Milo is in the shoe box!',
    ],
    glossary: [['under', 'bên dưới'], ['kitchen', 'nhà bếp'], ['hears', 'nghe thấy']],
    questions: [
      { qEn: 'What is the cat’s name?', qVi: 'Tên con mèo là gì?', options: ['Minh', 'Milo', 'Mimi'], answer: 1 },
      { qEn: 'Where does Minh look first?', qVi: 'Minh tìm ở đâu đầu tiên?', options: ['under the bed', 'in the garden', 'in the car'], answer: 0 },
      { qEn: 'Where is Milo?', qVi: 'Milo ở đâu?', options: ['in the kitchen', 'in the shoe box', 'on the table'], answer: 1 },
    ],
  },
  {
    id: 'market', level: 'A1', titleEn: 'A morning at the market', titleVi: 'Buổi sáng ở chợ', emoji: '🧺',
    text: [
      'On Sunday morning, An and her grandma go to the market.',
      'There are many colourful fruits: yellow mangoes, green watermelons and red dragon fruit.',
      'Grandma buys some vegetables and fish for lunch. An chooses three mangoes.',
      'The fruit seller smiles and gives An a small banana for free. An says, “Thank you!”',
    ],
    glossary: [['market', 'chợ'], ['colourful', 'nhiều màu sắc'], ['for free', 'miễn phí'], ['seller', 'người bán']],
    questions: [
      { qEn: 'When do they go to the market?', qVi: 'Họ đi chợ khi nào?', options: ['Saturday evening', 'Sunday morning', 'Monday afternoon'], answer: 1 },
      { qEn: 'How many mangoes does An choose?', qVi: 'An chọn mấy quả xoài?', options: ['two', 'three', 'five'], answer: 1 },
      { qEn: 'What does the seller give An?', qVi: 'Người bán tặng An cái gì?', options: ['a banana', 'a mango', 'a fish'], answer: 0 },
      { qEn: 'What does An say?', qVi: 'An nói gì?', options: ['Goodbye!', 'Sorry!', 'Thank you!'], answer: 2 },
    ],
  },
  {
    id: 'show', level: 'A1', titleEn: 'The class show', titleVi: 'Buổi biểu diễn của lớp', emoji: '🎤',
    text: [
      'Bảo’s class is getting ready for a show. Every child has a job.',
      'Linh plays the drum. Huy and Mai sing a song. Bảo is the MC.',
      'Before the show, Bảo feels scared. His hands are cold.',
      'His teacher says, “Take a deep breath and smile.” Bảo speaks clearly into the microphone. The audience claps. Bảo feels proud.',
    ],
    glossary: [['getting ready', 'chuẩn bị'], ['job', 'nhiệm vụ'], ['deep breath', 'hít thở sâu'], ['claps', 'vỗ tay']],
    questions: [
      { qEn: 'What is Bảo’s job?', qVi: 'Nhiệm vụ của Bảo là gì?', options: ['He plays the drum.', 'He is the MC.', 'He sings a song.'], answer: 1 },
      { qEn: 'How does Bảo feel before the show?', qVi: 'Trước buổi diễn Bảo cảm thấy thế nào?', options: ['scared', 'angry', 'sleepy'], answer: 0 },
      { qEn: 'What does the teacher tell him to do?', qVi: 'Cô giáo khuyên Bảo làm gì?', options: ['Run fast', 'Take a deep breath and smile', 'Sing louder'], answer: 1 },
      { qEn: 'How does Bảo feel at the end?', qVi: 'Cuối cùng Bảo cảm thấy thế nào?', options: ['proud', 'sad', 'hungry'], answer: 0 },
    ],
  },
  {
    id: 'turtle', level: 'A2', titleEn: 'The turtle on the beach', titleVi: 'Chú rùa trên bãi biển', emoji: '🐢',
    text: [
      'During the summer holiday, Khoa visited his uncle on an island.',
      'One evening, they walked along the beach and saw a small turtle. It was trapped in an old fishing net.',
      'Khoa wanted to help, but his uncle said, “Wait. We must be gentle, or we could hurt it.” Together they carefully cut the net.',
      'The turtle slowly crawled into the sea. Khoa decided to collect rubbish on the beach every morning so that other animals would be safe.',
    ],
    glossary: [['trapped', 'bị mắc kẹt'], ['fishing net', 'lưới đánh cá'], ['gentle', 'nhẹ nhàng'], ['rubbish', 'rác']],
    questions: [
      { qEn: 'Where did Khoa spend his holiday?', qVi: 'Khoa đi nghỉ hè ở đâu?', options: ['in the mountains', 'on an island', 'in a big city'], answer: 1 },
      { qEn: 'What was the problem?', qVi: 'Chuyện gì đã xảy ra?', options: ['The turtle was hungry.', 'The turtle was trapped in a net.', 'The turtle was lost in the forest.'], answer: 1 },
      { qEn: 'Why did the uncle say “Wait”?', qVi: 'Vì sao chú nói “Chờ đã”?', options: ['They had to be gentle.', 'It was too late.', 'He was tired.'], answer: 0 },
      { qEn: 'What did Khoa decide to do?', qVi: 'Khoa quyết định làm gì?', options: ['Buy a new net', 'Collect rubbish every morning', 'Keep the turtle at home'], answer: 1 },
    ],
  },
  {
    id: 'robot', level: 'A2', titleEn: 'Vy builds a robot', titleVi: 'Vy chế tạo rô-bốt', emoji: '🤖',
    text: [
      'Vy loves to imagine new machines. For the science fair, she wanted to build a robot that could water plants.',
      'Her first robot fell over. Her second robot spilled water everywhere. Vy felt like giving up.',
      'Her friend Nam said, “Mistakes help us learn. Let’s try together.” They made the base wider and used a smaller cup.',
      'On the day of the fair, the robot watered three plants perfectly. Vy learned that teamwork and practice make ideas come true.',
    ],
    glossary: [['science fair', 'hội chợ khoa học'], ['fell over', 'bị đổ'], ['giving up', 'bỏ cuộc'], ['wider', 'rộng hơn']],
    questions: [
      { qEn: 'What should Vy’s robot do?', qVi: 'Rô-bốt của Vy làm việc gì?', options: ['clean the floor', 'water plants', 'sing songs'], answer: 1 },
      { qEn: 'What happened to the second robot?', qVi: 'Rô-bốt thứ hai gặp chuyện gì?', options: ['It spilled water.', 'It flew away.', 'It worked perfectly.'], answer: 0 },
      { qEn: 'What did Nam say?', qVi: 'Nam đã nói gì?', options: ['Robots are boring.', 'Mistakes help us learn.', 'Let’s go home.'], answer: 1 },
      { qEn: 'What did Vy learn?', qVi: 'Vy học được điều gì?', options: ['Teamwork and practice help.', 'Robots are easy.', 'Never ask for help.'], answer: 0 },
    ],
  },
];

/** Reads English text aloud with the browser's built-in voice. Returns false when not supported. */
export function speakEnglish(text: string, rate = 0.85): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-GB';
    u.rate = rate;
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().startsWith('en-gb')) ||
      window.speechSynthesis.getVoices().find((v) => v.lang?.toLowerCase().startsWith('en'));
    if (voice) u.voice = voice;
    window.speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}
