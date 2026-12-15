import {OTP_LENGTH,RESEND_SECONDS} from '@/lib/config'

// The owner's admin guide (/guide): static, typed content. Every claim here was checked against the code when
// it was written. Change it in the same commit as the feature it describes. No secrets: only the site's own admin paths.

export const MODES=['cover','inner','desktop'] as const
export type Mode=typeof MODES[number]
export const MODE_NAMES:Record<Mode,string>={cover:'Galaxy Fold, folded (cover screen)',inner:'Galaxy Fold, unfolded',desktop:'Desktop or laptop'}

export type Task={text:string;href?:string}
export type GuideStep={
  id:string
  title:string
  /** What this area is for: 2–3 plain sentences. */
  intro:string
  tasks:Task[]
  /** "Good to know": rules and limits. */
  notes:string[]
  /** "Questions for you" (testing mode only). */
  questions:string[]
  tips:Record<Mode,string>
  /** Shows a "Best on desktop" note in the phone modes. */
  bestOnDesktop?:boolean
}

const digits=`${OTP_LENGTH}-digit`
const SIDE_BY_SIDE='Unfolded, you can open the admin and this guide side by side: open a link, then drag it to one half of the screen.'

export const STEPS:readonly GuideStep[]=[
  {id:'sign-in',title:'Signing in',
    intro:'You sign in with your email address. We send you an email with a sign-in link and a code. There is no password to remember.',
    tasks:[
      {text:'Sign out if you are signed in, then go to the sign-in page and enter your email.',href:'/sign-in'},
      {text:'Open the email and press the sign-in button. You arrive back on the site, signed in.'},
      {text:`Try it once more, but this time type the ${digits} code from the email into the sign-in page instead of pressing the button.`,href:'/sign-in'},
      {text:'Once you are in, open the admin.',href:'/admin'},
    ],
    notes:[
      `The code has ${OTP_LENGTH} digits. Spaces and dashes are ignored, so you can paste it as it appears in the email.`,
      'The code is the one to use when the email opens in a different app or browser from the site, for example inside your email app on the phone.',
      `"Resend" works again after ${RESEND_SECONDS} seconds. Each link and code works once, and only for a limited time (about an hour); if one has expired, ask for a new one.`,
      'For safety the sign-in page never says whether an email address has an account.',
    ],
    questions:['Did the email arrive quickly, and was it easy to find?','Which did you use: the button or the code? Did both work?','Was anything on the sign-in page unclear?'],
    tips:{cover:'On the cover screen the email often opens inside your email app. If the link opens somewhere unexpected, use the code instead.',inner:'Unfolded, keep the email on one side and the sign-in page on the other, then type the code across.',desktop:'If the email is on your phone and the site is on your computer, the code is the easy way: type it on the computer.'}},
  {id:'around',title:'Finding your way around',
    intro:'The admin is where you run the site. Every area is grouped by what it is for: Overview, Content, People, Site and You.',
    tasks:[
      {text:'Open the dashboard and read the cards. Each one opens its area.',href:'/admin'},
      {text:'Visit three areas from the menu, then come back to the dashboard.',href:'/admin'},
      {text:'Use "View website" to see the public site, then come back to the admin.'},
    ],
    notes:[
      'On a wide screen (1024 pixels or more) the admin menu sits on the left and stays in place as you scroll.',
      'On narrower screens, including the folded and unfolded Fold, the admin menu is inside the menu button at the top.',
      'Assistants see fewer areas than you: Tiers & prices, Site settings, Team and Activity are yours only.',
      'A small number next to Messages shows how many new messages are waiting.',
    ],
    questions:['Could you find each area without hunting for it?','Were any names in the menu unclear?'],
    tips:{cover:'Tap the menu button at the top to reach every admin area.',inner:'The menu button at the top holds every admin area. '+SIDE_BY_SIDE,desktop:'The admin menu is on the left. Hover over each item to see where it goes.'}},
  {id:'profile',title:'My profile',
    intro:'Your profile is how you appear in the admin, in the activity log and around the site. You can change your name and your photo.',
    tasks:[
      {text:'Change your display name and save.',href:'/admin/profile'},
      {text:'Add or change your profile photo.',href:'/admin/profile'},
    ],
    notes:[
      'Your sign-in email can\'t be changed here.',
      'When you upload a photo, hidden details such as location and camera information are removed before it is stored.',
    ],
    questions:['Did your new name and photo show where you expected?','Was the photo cropped or sized the way you wanted?'],
    tips:{cover:'Your phone\'s photo picker opens: choose a photo or take a new one.',inner:'Your phone\'s photo picker opens: choose a photo or take a new one.',desktop:'Choose a photo file from your computer.'}},
  {id:'text',title:'Site text',
    intro:'Here you change the words on each page of the website. Your changes are saved as drafts first, so nothing goes live until you publish the page.',
    tasks:[
      {text:'Open Site text and choose a page, for example Home.',href:'/admin/text'},
      {text:'Change a line of text and save it. It is marked "Unpublished change".',href:'/admin/text'},
      {text:'Use "Discard" on one change to go back to the live text.'},
      {text:'Make a small change again, then press "Publish page" and check it on the website.'},
    ],
    notes:[
      'Fields marked "(required)" can\'t be left empty.',
      'The top of each page shows how many unpublished changes it has.',
      '"Publish page" puts every unpublished change on that page live at once.',
      'There is no "restore an older version" button yet. Before a big rewrite, copy the old text somewhere safe.',
    ],
    questions:['Was it clear which changes were live and which were drafts?','Did your published change appear on the website as you expected?','Is there a page or piece of text you wanted to change but couldn\'t find?'],
    tips:{cover:'Editing long text is cramped on the cover screen. Try a short change here and save long edits for a bigger screen.',inner:'Unfolded is fine for short edits. '+SIDE_BY_SIDE,desktop:'Keep the website open in another tab so you can check each change after you publish.'},
    bestOnDesktop:true},
  {id:'images',title:'Images',
    intro:'Here you change the photos across the website. A new photo waits as an unpublished change until you publish its page.',
    tasks:[
      {text:'Open Images and choose a section.',href:'/admin/images'},
      {text:'Upload a new photo for one spot. It shows "Not published".',href:'/admin/images'},
      {text:'Use "Discard change" to go back to the live photo.'},
      {text:'Upload again, publish the page, and check the website.'},
      {text:'Open "History" on a spot to see the photos it has used.'},
    ],
    notes:[
      'Photos can be JPEG, PNG, WebP or AVIF, up to 15 MB each. They are resized for every screen automatically.',
      'Hidden details such as location and camera information are removed from every photo.',
      '"Default" marks the photo the site came with.',
      'A photo that is still used somewhere can\'t be deleted from History.',
      'Publishing a page from Images also puts that page\'s unpublished text live.',
      'Only you can change images; assistants can\'t.',
    ],
    questions:['Did the new photo look right on the website, on both phone and computer?','Was the difference between "uploaded" and "published" clear?'],
    tips:{cover:'Uploading works here, but checking how a photo sits on the page is easier on a bigger screen.',inner:'Unfolded gives a good preview. '+SIDE_BY_SIDE,desktop:'Have your photos ready in a folder before you start.'},
    bestOnDesktop:true},
  {id:'unpublished',title:'Unpublished changes',
    intro:'Changes to site text and images are drafts until you publish them. The admin marks every draft so you always know what visitors can and can\'t see yet.',
    tasks:[
      {text:'Make a text change on a page and leave it unpublished.',href:'/admin/text'},
      {text:'Look for the count of unpublished changes at the top of that page, and the badge on the field.'},
      {text:'Publish the page and watch the badges disappear.'},
    ],
    notes:[
      'Site text shows "Unpublished change" on each field and a count for the page.',
      'Images show "Not published" on each changed spot.',
      'Courses and free audio use their own Publish buttons instead (see the next steps).',
    ],
    questions:['Did you always know whether a change was live?','Would you like a single list of everything waiting to be published?'],
    tips:{cover:'Scroll to the top of a page to see its count of unpublished changes.',inner:'Scroll to the top of a page to see its count of unpublished changes.',desktop:'The count sits at the top of each page in Site text.'}},
  {id:'courses',title:'Courses: overview and tiers',
    intro:'Courses are your three paid tiers. Each tier holds modules, and each module holds lessons. This screen is where a tier is put together and published.',
    tasks:[
      {text:'Open Courses and choose a tier.',href:'/admin/courses'},
      {text:'Add a module, then change the order of the modules by dragging or with the arrows.',href:'/admin/courses'},
      {text:'Look at the "Publish tier" button and read what it asks before you confirm.'},
    ],
    notes:[
      'A tier needs a price and at least one published lesson before it can go live.',
      'A lesson is only visible on the website when the lesson, its module and its tier are all published.',
      'Unpublishing a tier hides it from everyone, members who own it included. To keep it for them, archive it instead.',
      'Only you can publish, unpublish or archive. Assistants can prepare everything.',
    ],
    questions:['Was the order of tier, module and lesson easy to follow?','Did publishing do what you expected?'],
    tips:{cover:'Use the arrows rather than dragging to reorder on the cover screen.',inner:'The arrows are easier than dragging on a touch screen. '+SIDE_BY_SIDE,desktop:'You can drag modules with the mouse, or use the arrows.'}},
  {id:'lessons',title:'Courses: modules and lessons',
    intro:'Inside a module you add the lessons: a title, a description, the audio and its transcript. This is the main workspace for building a course.',
    tasks:[
      {text:'Open a tier, then a module.',href:'/admin/courses'},
      {text:'Add a lesson and give it a title.'},
      {text:'Choose its audio: pick one from your library with "Use", or "Upload new".'},
      {text:'Turn on "Free preview" for one lesson so visitors can hear it for free.'},
      {text:'Publish the lesson, then the module, and check it on the website.'},
    ],
    notes:[
      'Audio can be MP3 or M4A, up to 300 MB.',
      'The audio library lets you search, shows where each file is used, and reuses a file without uploading it again.',
      'You can delete an audio file from the library only when nothing uses it.',
      'Changing the audio of a live lesson, free previews, and publishing are yours only.',
    ],
    questions:['Did uploading and choosing audio feel straightforward?','Was anything missing that you need to build a lesson?','How long did a large upload take, and did you know it was working?'],
    tips:{cover:'Long uploads can stop if the phone sleeps. Keep the screen on until the upload finishes.',inner:'Keep the screen on during uploads. '+SIDE_BY_SIDE,desktop:'Have your audio files ready in a folder before you start.'},
    bestOnDesktop:true},
  {id:'audio',title:'Free audio',
    intro:'Free audio is what anyone can play on the website without paying. It is a good way for new visitors to meet your work.',
    tasks:[
      {text:'Open Free audio and add a new session.',href:'/admin/audio'},
      {text:'Give it a title and choose or upload its audio.',href:'/admin/audio'},
      {text:'Try to publish it before its transcript is approved, and read the message.'},
      {text:'Approve its transcript (next step), then publish and play it on the website.'},
    ],
    notes:[
      'A free audio needs a title, an audio file and an approved transcript before it can be published.',
      '"Delete permanently" removes the session; the audio file stays in your library.',
      'Changing the audio of a live session is yours only.',
    ],
    questions:['Was it clear what was still needed before publishing?','Did the audio play well on the website?'],
    tips:{cover:'Play the published session on your phone too: that is how many visitors will hear it.',inner:'Play the published session unfolded and folded to check both.',desktop:'Check the published session on your phone as well.'}},
  {id:'transcripts',title:'Transcripts',
    intro:'Every recording has a written transcript, for people who prefer to read or can\'t listen. You check each one before it goes public.',
    tasks:[
      {text:'Open Transcripts and choose one waiting for review.',href:'/admin/transcripts'},
      {text:'Paste a transcript, or upload a .txt or .md file.',href:'/admin/transcripts'},
      {text:'Read it through, then approve it.'},
    ],
    notes:[
      'A transcript must be approved before its free audio can be published.',
      'Changing the transcript of something already live is yours only.',
      'Transcripts are not written automatically yet: for now you paste or upload them.',
    ],
    questions:['Was reviewing a transcript comfortable to read?','Is pasting or uploading the text easy for you to do?'],
    tips:{cover:'Reading a whole transcript on the cover screen is tiring. Try one here and do the rest on a bigger screen.',inner:'Unfolded is comfortable for reading. '+SIDE_BY_SIDE,desktop:'Have the transcript files ready in a folder.'},
    bestOnDesktop:true},
  {id:'tiers',title:'Tiers & prices',
    intro:'Here you set each tier\'s name, its one-line description, its full description and its price.',
    tasks:[
      {text:'Open Tiers & prices and change the one-line description of a tier. Save.',href:'/admin/tiers'},
      {text:'Change a price and read the confirmation before you save it.',href:'/admin/tiers'},
      {text:'Check the tier on the website.'},
    ],
    notes:[
      'Prices are in pounds (GBP).',
      'A new price applies to new purchases only. Members who already own the tier keep their access.',
      'Each tier has its own colour: Tier 1 brown, Tier 2 white, Tier 3 blue.',
      'Only you can change prices.',
    ],
    questions:['Did the new name, text and price show on the website?','Was the price confirmation clear?'],
    tips:{cover:'The number keypad opens for the price.',inner:'The number keypad opens for the price. '+SIDE_BY_SIDE,desktop:'Keep the public tier page open in another tab to check your changes.'}},
  {id:'messages',title:'Messages',
    intro:'Messages sent through the contact form arrive here. You read them in the admin and reply from your own email.',
    tasks:[
      {text:'Send yourself a message from the contact page on the website.',href:'/contact'},
      {text:'Open Messages and find it under New.',href:'/admin/messages'},
      {text:'Open it, then press Reply: your email app opens with the address filled in.'},
      {text:'Try "Mark as unread", then Archive, then Restore.'},
    ],
    notes:[
      'Opening a new message marks it as read.',
      'Messages are sorted into New, Read and Archived.',
      'Assistants can read and answer messages too.',
    ],
    questions:['Did the test message arrive, and did Reply open your email?','Would you like to be told by email when a new message arrives?'],
    tips:{cover:'Reply opens your phone\'s email app.',inner:'Reply opens your phone\'s email app. '+SIDE_BY_SIDE,desktop:'Reply opens your computer\'s email program, if one is set up.'}},
  {id:'members',title:'Members',
    intro:'Members are the people who have joined the website. Here you see who they are, which tiers they own and how far they have listened.',
    tasks:[
      {text:'Open Members and look at the totals at the top: all members, those who own at least one tier, and those who joined in the last 30 days.',href:'/admin/members'},
      {text:'Search for a member by name or email.',href:'/admin/members'},
      {text:'Open a member\'s profile with "View profile".'},
      {text:'With a test account, use "Give access to a tier", then "Remove access", and read each confirmation.'},
    ],
    notes:[
      'Progress shows how much of the published lessons in their tiers a member has listened to.',
      '"Free listener" means a member who doesn\'t own any tier yet.',
      'Giving access is lifetime access to that tier. Removing access stops them listening but keeps their purchase history.',
      'Assistants can see members, but only you can give or remove access.',
    ],
    questions:['Could you find a member quickly?','Is the information about each member what you need?','Did giving and removing access work as you expected?'],
    tips:{cover:'Use the search box rather than scrolling to find someone.',inner:'Use the search box to find someone quickly. '+SIDE_BY_SIDE,desktop:'Use the search box to find someone quickly.'}},
  {id:'coaching',title:'Coaching settings',
    intro:'Here you set what the website says about your one-to-one coaching: the intro text, session length, price, location and cancellation policy, and the link to your booking page.',
    tasks:[
      {text:'Open Coaching settings and change the intro text. Save.',href:'/admin/coaching'},
      {text:'Check the session length, location and cancellation policy, then save.',href:'/admin/coaching'},
      {text:'Look at the coaching page on the website to see your changes.',href:'/coaching'},
    ],
    notes:[
      'Booking and payment through Cal.com aren\'t connected yet, so members can\'t book a session on the website for now.',
      'Once connected, availability and session types will come from your Cal.com account.',
      'Only you can change the coaching price. Assistants can change the rest.',
    ],
    questions:['Does the coaching page say what you want it to say?','Is anything missing about your sessions that people should know before booking?'],
    tips:{cover:'Long text such as the cancellation policy is easier to edit on a bigger screen.',inner:'Unfolded is fine for editing these fields. '+SIDE_BY_SIDE,desktop:'Keep the coaching page open in another tab to check your changes.'}},
  {id:'settings',title:'Site settings',
    intro:'Site settings hold a few details used across the whole website: your contact email, your social links, and the title and description search engines show.',
    tasks:[
      {text:'Open Site settings and check the contact email.',href:'/admin/settings'},
      {text:'Add a social link with "+ Add another link", then save.',href:'/admin/settings'},
      {text:'Read the default SEO title and description, and change them if they don\'t sound like you.'},
    ],
    notes:[
      'The default SEO title and description are what search engines such as Google can show for your site.',
      'Only you can see and change Site settings.',
    ],
    questions:['Are your contact email and social links right?','Do the SEO title and description describe your work well?'],
    tips:{cover:'Your phone may suggest saved links and emails as you type.',inner:'Unfolded is fine for these short fields. '+SIDE_BY_SIDE,desktop:'Keep your social profiles open in other tabs to copy their links.'}},
  {id:'activity',title:'Activity',
    intro:'Activity is a record of every change made in the admin: who changed what, and when. It helps you see what your team has done.',
    tasks:[
      {text:'Open Activity and find the changes you made in the earlier steps.',href:'/admin/activity'},
      {text:'Filter by who made a change, by what kind of change, or by dates. Then use "Clear filters".',href:'/admin/activity'},
      {text:'Use "Load more" to see older entries.'},
    ],
    notes:['Only you can see Activity.'],
    questions:['Could you find your own changes easily?','Is anything missing from the record that you would want to see?'],
    tips:{cover:'The filters stack above the list; scroll down for the entries.',inner:'Unfolded shows more of each entry. '+SIDE_BY_SIDE,desktop:'The filters sit above the list.'}},
  {id:'team',title:'Team and roles',
    intro:'Your team is you and any assistants you trust. Assistants help prepare content, but only you can publish, set prices or change the website\'s pages.',
    tasks:[
      {text:'Open Team and read what an assistant can and can\'t do.',href:'/admin/team'},
      {text:'Ask the person to sign up on the website first, then use "Invite an assistant" with their name and email.',href:'/admin/team'},
      {text:'Use "Remove access" to take their admin access away.'},
    ],
    notes:[
      'A person needs an account on the website before you can add them.',
      'Assistants can upload and edit audio and lessons, review transcripts and manage coaching settings.',
      'Assistants can\'t publish, change prices, change member access or edit site pages.',
      'Removing access takes effect immediately.',
    ],
    questions:['Is the split between your role and an assistant\'s what you want?','Was adding someone clear, given they must sign up first?'],
    tips:{cover:'Try adding someone you trust with a test account first.',inner:'Try adding someone with a test account first. '+SIDE_BY_SIDE,desktop:'Try adding someone with a test account first.'}},
  {id:'next',title:'What\'s coming next',
    intro:'A few things are planned but not built yet. This is what they will do.',
    tasks:[],
    notes:[
      'Coaching booking with Cal.com: members purchase a session first, then choose their time.',
      'Purchases with Stripe: members purchase tiers on the website.',
      'Automatic transcripts: a first draft is written for you to check and approve.',
      'Adding a new tier, beyond the three you have now.',
      'A visual site editor: change text and photos while looking at the page itself.',
    ],
    questions:['Which of these matters most to you?','Is there anything else you need before launch?'],
    tips:{cover:'Nothing to try here yet.',inner:'Nothing to try here yet.',desktop:'Nothing to try here yet.'}},
]

export const SEND_TITLE='Send your answers'
