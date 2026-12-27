"""Builds the static site into public/. Run: python3 build.py"""
import html, os, re, shutil
SITE = 'https://yardandhomeqc.com'
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'public')
def icon(d): return f'<svg viewBox="0 0 48 48" aria-hidden="true">{d}</svg>'
ICONS = {
 'tree': icon('<path d="M24 44V20M24 32l8-7M24 27l-6-5"/><path d="M15 34a10 10 0 0 1-4-18 13 13 0 0 1 26 0 10 10 0 0 1-4 18"/>'),
 'concrete': icon('<path d="M5 30l19-10 19 10-19 10z"/><path d="M5 30v5l19 10 19-10v-5M24 40v5M14.5 25l19 10M33.500 25l-19 10"/><path d="M12 14h24"/>'),
 'landscaping': icon('<path d="M24 42V22"/><path d="M24 26C13 26 9 19 9 9c10 0 15 6 15 17zM24 32c0-9 5-14 15-14 0 9-5 14-15 14z"/><path d="M8 42h32"/>'),
 'gutters': icon('<path d="M4 22L24 7l20 15"/><path d="M6 22h36v6H6z"/><path d="M36 28v9l5 5"/>'),
}
DATE = '2026-12-26'
pages = []

def page(path, title, desc, body, index=True):
    url = SITE + path
    robots = '' if index else '<meta name="robots" content="noindex">'
    doc = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title><meta name="description" content="{html.escape(desc)}">{robots}
<link rel="canonical" href="{url}"><link rel="icon" href="/icon.svg" type="image/svg+xml">
<meta property="og:title" content="{title}"><meta property="og:description" content="{html.escape(desc)}"><meta property="og:url" content="{url}"><meta property="og:type" content="website"><meta property="og:site_name" content="Yard and Home QC"><meta property="og:image" content="{SITE}/share.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="Yard and Home QC"><meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600;700&display=swap">
<meta name="theme-color" content="#12372a"><link rel="stylesheet" href="/style.css"></head><body><a class="skip" href="#main">Skip to main content</a>
<header><div class="in"><a class="logo" href="/">Yard and Home QC</a><nav aria-label="Main"><a href="/tree-removal/">Trees</a><a href="/concrete/">Concrete</a><a href="/landscaping/">Landscaping</a><a href="/gutters/">Gutters</a></nav><a class="btn" href="/quote/">Get a quote</a></div></header>
<main id="main" tabindex="-1">{body}</main>
<footer class="band"><div class="in"><h2>Yard and Home QC</h2><p>Yard and Home QC is a referral service, not a contractor. Companies pay us for the requests we send. The companies are independent and responsible for their own work.</p>
<p class="fl"><a href="/quote/">Get a quote</a><a href="/for-companies/">For companies</a><a href="/contact/">Contact</a><a href="/privacy/">Privacy</a></p></div></footer></body></html>'''
    f = os.path.join(OUT, '404.html' if path == '/404' else path.strip('/') + '/index.html' if path != '/' else 'index.html')
    os.makedirs(os.path.dirname(f), exist_ok=True)
    open(f, 'w').write(doc)
    if index: pages.append(url)

def li(items): return '<ul class="signs">' + ''.join(f'<li>{i}</li>' for i in items) + '</ul>'
def btn(text, href): return f'<a class="btn" href="{href}">{text}</a>'

def trade(path, job, title, desc, h1, lead, side, signs_h, signs_p, signs, cost, notes, cta):
    q = f'/quote/?job={job}'
    n = ''.join(f'<div><h2>{h}</h2><p>{p}</p></div>' for h, p in notes)
    page(path, title, desc, f'''<div class="band top"><div class="in cols"><div><h1>{h1}</h1><p>{lead}</p>{btn(cta, q)}</div><div><h2 class="s">{side[0]}</h2>{side[1]}</div></div></div>
<div class="band"><div class="in cols"><div><h2>{signs_h}</h2><p>{signs_p}</p></div>{li(signs)}</div></div>
<div class="band leaf"><div class="in cols">{cost}</div></div>
<div class="band"><div class="in cols">{n}</div><div class="in" style="margin-top:28px">{btn(cta, q)}</div></div>''')

def form(name, action, subject, fields, button):
    return f'''<form name="{name}" method="POST" action="{action}" data-netlify="true" netlify-honeypot="bot-field"><input type="hidden" name="form-name" value="{name}"><input type="hidden" name="subject" value="{subject}"><p hidden><label>Leave this empty <input name="bot-field" tabindex="-1" autocomplete="off"></label></p>{fields}<button class="btn">{button}</button></form>'''
def field(label, control): 
    i = re.search(r'id="([^"]+)"', control).group(1)
    return f'<div class="f"><label for="{i}">{label}</label>{control}</div>'
EMAIL = field('Email', r'<input id="email" name="email" type="email" autocomplete="email" required maxlength="200" pattern="[^\s@]+@[^\s@]+\.[^\s@]+" title="Enter a full email address, like name@example.com">')
NAME = field('Your name', r'<input id="name" name="name" autocomplete="name" required maxlength="100" pattern="(?!.*(:\/\/|www\.|\.[A-Za-z]{2,}\/)).*\S.*" title="Enter your name, without any web links">')
PHONE = field('Phone', r'<input id="phone" name="phone" type="tel" autocomplete="tel" required pattern="(?!\D*1?\D*(\d)(\D*\1){9}\D*$)\D*1?\D*[2-9](\D*\d){9}\D*" title="Enter a real 10-digit phone number, starting with the area code">')

shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT)
shutil.copy(os.path.join(ROOT, 'src/style.css'), OUT); shutil.copy(os.path.join(ROOT, 'src/icon.svg'), OUT); [shutil.copy(os.path.join(ROOT, 'src', x), OUT) for x in ('share.png', 'contours.svg', 'quote.js', 'admin.js')]

page('/', 'Tree, Concrete, Landscaping and Gutter Quotes | Yard and Home QC',
 'Tell us about your yard or home project once and we connect you with one local company. Serving Davenport, Bettendorf, Moline, East Moline and Rock Island.',
 f'''<div class="band top hero"><div class="in cols"><div><h1>Find a local pro for your home project</h1><p>Tell us about the job once. We'll pass it to one Quad Cities company that does that work. It's free for homeowners.</p><p class="sub">Davenport, Bettendorf, Moline, East Moline, Rock Island and nearby</p></div>
<form class="start" action="/quote/" method="get"><h2 class="s">Start your request</h2><div class="f"><label for="job">What do you need done?</label><select id="job" name="job"><option value="tree-removal">Tree removal</option><option value="concrete">Concrete</option><option value="landscaping">Landscaping</option><option value="gutters">Gutters</option></select></div><div class="f"><label for="zip">ZIP code of the job</label><input id="zip" name="zip" inputmode="numeric" maxlength="5" autocomplete="postal-code" placeholder="52801"></div><button class="btn">Continue</button></form></div></div>
<div class="band"><div class="in"><h2>What we can help with</h2><div class="jobs">
<a href="/tree-removal/">{ICONS['tree']}<h3>Tree removal</h3><p>Dead or leaning trees, storm damage, trimming and stump grinding</p><b>See details</b></a>
<a href="/concrete/">{ICONS['concrete']}<h3>Concrete</h3><p>Driveways, patios, sidewalks, steps and garage floors</p><b>See details</b></a>
<a href="/landscaping/">{ICONS['landscaping']}<h3>Landscaping</h3><p>Retaining walls, planting beds, sod, drainage and yard cleanup</p><b>See details</b></a>
<a href="/gutters/">{ICONS['gutters']}<h3>Gutters</h3><p>New gutters, repairs, guards and cleaning</p><b>See details</b></a></div></div></div>
<div class="band leaf"><div class="in"><h2>How it works</h2><div class="cols"><div><h3>You describe the job</h3><p>Pick the type of work, add your ZIP code and tell us what's going on.</p></div><div><h3>One company gets it</h3><p>We share your request with one local company, so your number isn't passed to a long list.</p></div><div><h3>You decide</h3><p>They contact you to talk it over and arrange a quote. You're never obligated to hire them.</p></div></div></div></div>
<div class="band"><div class="in cols"><h2>Good to know</h2><div class="faq"><div><h3>Who does the work?</h3><p>An independent local company. We connect you with them and don't do the work ourselves.</p></div><div><h3>How is this free?</h3><p>Companies pay us for the requests we send them. Homeowners don't pay us anything.</p></div><div><h3>What should I check first?</h3><p>Before work starts, ask for a written price, proof of insurance and any license your city requires.</p></div></div></div></div>
<div class="band top slim"><div class="in row"><div><h2>Run a local company?</h2><p>Get requests from Quad Cities homeowners that go to you and nobody else.</p></div><a class="btn" href="/for-companies/">See how it works</a></div></div>''')

trade('/tree-removal/', 'tree-removal', 'Tree Removal in Davenport, Bettendorf and Moline | Yard and Home QC',
 'Dead ash, storm damage or a tree too close to the house? See warning signs, typical Davenport prices and request a quote from one local tree company.',
 'Tree removal in the Quad Cities', "Got a dead ash, a storm-damaged limb or a tree too close to the house? Send the details and we'll connect you with a local tree company.",
 ("If it's urgent", '<p>Stay well away from any tree or limb touching a power line, and call your electric utility. If someone is hurt or in immediate danger, call 911.</p><p>Our form isn\'t an emergency service.</p>'),
 'Signs a tree may need to come down', 'A tree professional can tell you whether trimming or treatment would be enough.',
 ['It has started leaning, or the lean is getting worse','Large limbs are dead, cracked or hanging','The trunk is hollow, split or has mushrooms at the base','Soil is lifting around the roots','An ash tree has a thinning top, sprouts low on the trunk, or heavy woodpecker damage'],
 '''<div><h2>What it costs in Davenport</h2><p class="price long">About $540 to $1,100</p><p>Published averages for tree removal in Davenport vary. Today's Homeowner lists $543 and HomeBlue lists $1,100. We checked both in December 2026.</p></div><div><h3>Published range: $210 to $1,900</h3><div class="rng"><i></i></div><div class="ends"><span>$210 low</span><span>$1,900 high</span></div><p style="margin-top:20px">Height, trunk size, access, nearby wires and stump removal all change the price. Both sites last updated these figures in early 2025, so today's prices may be higher.</p><p>Sources: <a href="https://todayshomeowner.com/near-me/iowa/davenport/tree-removal/">Today's Homeowner</a> and <a href="https://www.homeblue.com/tree-service/davenport-ia-tree-removal-cost.htm">HomeBlue</a></p></div>''',
 [('Ash trees and the emerald ash borer','This beetle was found in Davenport in 2015, and it kills untreated ash trees. Dead ash turns brittle, which makes removal riskier the longer it stands.'),
  ('Trees near the street','A tree between the sidewalk and the street may belong to the city, even if you mow around it. Check with your city before anyone cuts it. Davenport requires tree companies to be licensed, so ask to see the license.'),
  ('Ask about the stump','Stump grinding is often a separate charge. Ask whether the price includes grinding, hauling away the wood and filling the hole.')], 'Request a tree quote')

trade('/concrete/', 'concrete', 'Concrete Driveways and Patios in the Quad Cities | Yard and Home QC',
 'Cracked driveway, sinking steps or a new patio? See typical Davenport concrete prices, what to ask, and request a quote from one local company.',
 'Concrete work in the Quad Cities', "Need a new driveway, a patio or a set of steps that doesn't rock? Send the details and we'll connect you with a local concrete company.",
 ('Helpful details to include', li(['Rough length and width','Whether old concrete has to come out','Plain, stamped or colored','How a truck can reach the spot'])),
 'Repair or replace?', 'Small cracks can often be filled. These usually mean a bigger job.',
 ['Slabs have sunk or risen, leaving a lip you can trip on','Cracks are wide, or keep coming back after they are filled','Water runs toward the house or pools on the surface','The top layer is flaking off across a large area'],
 '''<div><h2>What it costs in Davenport</h2><p class="price">$3 to $7</p><p>That's the per-square-foot range Today's Homeowner lists for concrete in Davenport. The page was last updated in February 2025 and uses some 2022 figures, so today's prices may be higher.</p></div><div><h3>Typical projects</h3><ul class="signs"><li>Driveway: $4,037 to $7,569</li><li>Patio: $1,615 to $5,046</li></ul><p style="margin-top:20px">Removing old concrete, thickness, finish and access all change the price. <a href="https://todayshomeowner.com/near-me/iowa/davenport/concrete/">See the source</a></p></div>''',
 [('Plan around the weather','Freezing weather makes concrete harder to pour well, so many outdoor jobs wait until spring. Asking for quotes in winter can help you get on the schedule early.'),
  ('Protect it the first winter','Road salt and ice melt can damage new concrete. Ask the company how long to stay off it, and what to use on ice the first year.'),
  ('Ask about permits','Work that touches a public sidewalk or the street may need city approval. Ask who will get the permit, and whether the company holds the license your city requires.')], 'Request a concrete quote')

trade('/landscaping/', 'landscaping', 'Landscaping Quotes in the Quad Cities | Yard and Home QC',
 'Retaining walls, drainage, sod, planting beds or cleanup. See how to plan the job and request a quote from one local Quad Cities landscaping company.',
 'Landscaping in the Quad Cities', "Planning a retaining wall, fixing a soggy yard or starting over on the front beds? Send the details and we'll connect you with a local landscaping company.",
 ('Before anyone digs', '<p>Call 811 a few days ahead. It\'s free, and utility companies will mark their buried lines. Your landscaper should do this for their own work, so ask them to confirm it.</p>'),
 'Work you can ask for', 'Not sure what you need? Describe the problem and let the company suggest a fix.',
 ['Retaining walls and paver patios','Drainage and regrading for standing water','New sod or seeding','Planting beds, mulch and edging','Overgrown yard cleanup'],
 '''<div><h2>What changes the price</h2><p>Landscaping covers everything from one afternoon of mulch to a full backyard, so a single average wouldn't tell you much.</p></div><div><h3>These matter most</h3><ul class="signs"><li>Size of the area</li><li>Materials, especially stone and block</li><li>Slope and drainage</li><li>Whether equipment can get into the yard</li></ul></div>''',
 [('Fix water first','If the yard stays wet or water runs toward the house, sort that out before planting. New beds and sod won\'t last in standing water.'),
  ('Walls need drainage too','A retaining wall holds back wet soil as well as dry. Ask how water will drain from behind it, and whether a wall that height needs a permit.'),
  ('Ask about the plants','Find out whether plants and sod come with a guarantee, and who waters them for the first few weeks.')], 'Request a landscaping quote')

trade('/gutters/', 'gutters', 'Gutter Installation, Repair and Cleaning in the Quad Cities | Yard and Home QC',
 'Overflowing, sagging or leaking gutters? See what to look for and request a quote from one local Quad Cities gutter company.',
 'Gutters in the Quad Cities', "Overflowing, sagging or pulling away from the house? Send the details and we'll connect you with a local gutter company.",
 ('Stay off the ladder in bad weather', '<p>Wet or icy ladders cause serious falls. If a gutter is hanging near a power line, keep away and call your electric utility.</p>'),
 'Signs your gutters need attention', 'You can spot most of these from the ground during a good rain.',
 ['Water spills over the edge','Gutters sag or have pulled away from the house','Joints or corners drip','Water pools near the foundation, or the basement gets damp','Paint is peeling or siding is stained below the gutter'],
 '''<div><h2>Clean, repair or replace?</h2><p>Start with the smallest fix that solves the problem.</p></div><div><ul class="signs"><li><b>Clean</b> when water overflows but the gutters are straight and solid</li><li><b>Repair</b> when one joint, bracket or downspout has failed</li><li><b>Replace</b> when several sections sag, leak or have rusted through</li></ul></div>''',
 [('Clean them twice a year','Late spring and late fall work well for most homes. Houses under large trees may need it more often.'),
  ('Watch the downspouts','A downspout that empties beside the wall can send water into the basement. Ask about extensions that carry it several feet away.'),
  ('Think before buying guards','Guards cut down on cleaning but rarely end it. Ask what they cost to maintain and what the warranty covers.')], 'Request a gutter quote')

page('/quote/', 'Request a Free Quote | Yard and Home QC', 'Tell us about your tree, concrete, landscaping or gutter job and we connect you with one local Quad Cities company. Free for homeowners.',
 '<div class="band soft full"><div class="in cols"><div><h1>Tell us about the job</h1><p>We\'ll share your request with one local company that does this kind of work. They\'ll contact you to arrange a quote.</p><p>We\'re still signing up our first local companies. We\'ll email you either way, whether or not we find a match.</p><p>We cover Davenport, Bettendorf, Moline, East Moline, Rock Island and nearby towns.</p></div><div>'
 + form('quote', '/thank-you/', 'New quote request from Yard and Home QC',
  '<div class="two">' + field('Type of work','<select id="job" name="job"><option value="Tree removal">Tree removal</option><option value="Concrete">Concrete</option><option value="Landscaping">Landscaping</option><option value="Gutters">Gutters</option></select>')
  + field('When do you need it?','<select id="when" name="timing"><option>As soon as possible</option><option>Within a month</option><option>In one to three months</option><option>Just getting prices</option></select>') + '</div>'
  + field('What needs to be done?','<textarea id="details" name="details" rows="4" maxlength="3000" required placeholder="Example: a dead ash about 40 feet tall, near the garage"></textarea>')
  + '<div class="two">' + NAME + PHONE + '</div>'
  + EMAIL + field('ZIP code of the job', r'<input id="zip" name="zip" inputmode="numeric" autocomplete="postal-code" required maxlength="5" pattern="(527|528|612)\d{2}" title="Enter a Quad Cities area ZIP code, starting with 527, 528 or 612">')
  + '<div class="f"><label class="ok" for="consent"><input id="consent" name="consent" type="checkbox" required value="Agreed: share this request with one local company, which may call or text me about it at the number above."><span>Share this request with one local company, which may call or text me about it at the number above. See our <a href="/privacy/">privacy policy</a>.</span></label></div>', 'Send my request')
 + '''</div></div></div><script src="/quote.js" defer></script>''')

plans = [('Starter','$99',3,'Open now'),('Growth','$189',6,'Coming soon'),('Pro','$299',10,'Coming soon')]
page('/for-companies/', 'Leads for Quad Cities Contractors | Yard and Home QC', 'Exclusive quote requests from Quad Cities homeowners for tree, concrete, landscaping and gutter companies. Each request goes to one company.',
 '<div class="band top"><div class="in cols"><div><h1>Get quote requests from local homeowners</h1><p>We connect homeowners who need work done with one local company. Each request goes to you and nobody else.</p>' + btn('Ask about a spot','#join') + '</div><div class="lead"><h2 class="s">What a request looks like</h2><dl><dt>Work</dt><dd>Tree removal</dd><dt>Timing</dt><dd>Within a month</dd><dt>Details</dt><dd>Dead ash, about 40 feet tall, near the garage</dd><dt>Contact</dt><dd>Name, phone, email and ZIP code</dd><dt>OK to call</dt><dd>Yes</dd></dl><p>Example only</p></div></div></div>'
 + '<div class="band"><div class="in"><h2>What you can expect</h2><div class="cols"><div><h3>One company per request</h3><p>You aren\'t racing four other companies to call the same person.</p></div><div><h3>You choose the work</h3><p>Tell us the jobs and towns you want. We only send requests that match.</p></div><div><h3>No leads, no bill</h3><p>We\'re new and signing up our first companies. You don\'t pay until leads are coming in.</p></div></div></div></div>'
 + '<div class="band leaf"><div class="in"><h2>Monthly plans</h2><p>One flat price each month. If we send fewer leads than your plan includes, we add the missing ones to a later month at no extra cost. Cancel anytime.</p><div class="pg">'
 + ''.join(f'<div class="plan"><h3>{n}</h3><p class="amt">{p}</p><p>a month</p><p><b>{c} exclusive leads</b></p><p>Missing leads carry over</p><p class="st{" open" if s=="Open now" else ""}">{s}</p></div>' for n,p,c,s in plans)
 + '</div><p>These prices are for tree removal, landscaping and gutters. Concrete is priced separately. A lead is a request for work you do, in the area you serve, with a working phone number. Winning the job is up to you, so we don\'t give refunds or credits for leads that don\'t hire you.</p></div></div>'
 + '<div class="band" id="join"><div class="in cols"><div><h2>Ask about a spot</h2><p>We\'re starting with one company for each type of work. Tell us what you do and we\'ll get in touch. This isn\'t a contract and you won\'t be charged.</p></div>'
 + form('company', '/thank-you-companies/', 'New company inquiry from Yard and Home QC', field('Company name','<input id="company" name="company" autocomplete="organization" required>') + '<div class="two">' + NAME + PHONE + '</div>' + field('What work do you want, and in which towns?','<textarea id="work" name="work" rows="4" maxlength="3000" required></textarea>'), 'Send') + '</div></div>')

page('/contact/', 'Contact | Yard and Home QC', 'Contact Yard and Home QC with a question or a request about your information.',
 '<div class="band soft full"><div class="in cols"><div><h1>Contact us</h1><p>Have a question, a problem with a company we sent you to, or want your information deleted? Send a message.</p><p>If you need work done, <a href="/quote/">request a quote</a> instead.</p></div>'
 + form('contact', '/thank-you-message/', 'New message from Yard and Home QC', NAME + EMAIL + field('Message','<textarea id="message" name="message" rows="5" maxlength="3000" required></textarea>'), 'Send message') + '</div></div>')

page('/admin/', 'Manage Leads | Yard and Home QC', 'Private page', open(os.path.join(ROOT, 'src/admin.html')).read(), False)

def thanks(path, h, p, b): page(path, 'Thank You | Yard and Home QC', h, f'<div class="band soft full"><div class="in"><h1>{h}</h1><p>{p}</p>{b}</div></div>', False)
thanks('/thank-you/', 'We got your request', "If we have a local company that fits, we'll email you their name and they'll call or text you. If we don't have one yet, we'll keep looking for 3 days and email you either way. Before you hire anyone, get the price in writing and ask for proof of insurance.", btn('Back to the homepage','/'))
thanks('/thank-you-companies/', 'Thanks for reaching out', "We'll call to talk about the work you want. Nothing is charged for asking.", btn('Back to the homepage','/'))
thanks('/thank-you-message/', 'We got your message', "We'll reply by email.", btn('Back to the homepage','/'))
page('/404', 'Page Not Found | Yard and Home QC', 'Page not found', f'<div class="band soft full"><div class="in"><h1>We can\'t find that page</h1><p>It may have moved. Try the homepage or request a quote.</p>{btn("Go to the homepage","/")}</div></div>', False)

page('/privacy/', 'Privacy Policy | Yard and Home QC', 'What Yard and Home QC collects, who sees it and how to have it deleted.',
 '''<div class="band"><div class="in prose"><h1>Privacy policy</h1><p>Last updated December 26, 2026</p>
<h2>What we collect</h2><p>We collect what you type into our forms. For a quote request, that's your name, phone number, email, ZIP code, the job details, your timing and your permission to be contacted. For company inquiries and messages, it's what you enter in those forms. Our web host also records basic technical information, such as IP addresses, to run the site and block spam.</p>
<h2>How we use it</h2><p>We use quote requests to find a local company for your job, to email you about the request, and to keep records of what we sent. We use inquiries and messages to reply to you.</p>
<h2>Who sees it</h2><p>We share a quote request with one local company that does the type of work you asked for. <b>That company pays us for these requests.</b> It is independent and handles your information under its own practices. We don't share your request with more companies unless you ask us to.</p>
<p>Our system matches requests to companies automatically. Netlify hosts this site and stores form submissions for us, and Resend delivers our emails. Our fonts load from Google, which receives your IP address when they do. We may also share information if the law requires it.</p>
<h2>Calls and texts</h2><p>When you check the box on the quote form, you agree that one local company may call or text you about that request. You can tell the company to stop at any time. You don't have to hire anyone.</p>
<h2>Cookies</h2><p>We don't use advertising or analytics cookies.</p>
<h2>Seeing or deleting your information</h2><p>Use the <a href="/contact/">contact page</a> to ask what we have or to have it deleted. We delete quote requests from our lead system after 12 months. Copies may stay in our form records and email until you ask us to delete them. If we've already shared a request, you'll need to ask that company to delete its copy too.</p>
<h2>Children</h2><p>This site is for adults arranging work on a home. We don't knowingly collect information from children under 13.</p>
<h2>Changes</h2><p>If we change this policy, we'll update the date at the top.</p></div></div>''')

open(os.path.join(OUT,'robots.txt'),'w').write(f'User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n')
open(os.path.join(OUT,'sitemap.xml'),'w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(f'<url><loc>{u}</loc><lastmod>{DATE}</lastmod></url>\n' for u in pages) + '</urlset>\n')
print(len(pages), 'indexable pages')
