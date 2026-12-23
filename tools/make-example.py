"""Builds data/example.json and CREDITS.md: Ada Lovelace and the people above her.

    python3 tools/make-example.py [cache folder]

The facts come from Wikidata (CC0), then the tables below correct them by hand. Everything downloaded is kept in the
cache folder (tools/.cache by default, not for sharing), so a second run asks the internet for nothing. Needs Pillow for the portraits.
"""
import base64, html, io, json, re, sys, time, urllib.parse, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
CACHE = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / 'tools' / '.cache'
ROOT, DEEPEST = 'Q7259', 9  # 10 works too, but the outer ring turns to slivers and little there can be checked
MONTHS = 'January February March April May June July August September October November December'.split()

# ---------- hand corrections ----------

# Records left out: no name of their own, a name that is only a guess, or the same person twice.
LEAVE_OUT = {
    'Q111465671', 'Q104503319', 'Q75521690', 'Q75934515', 'Q111465688', 'Q75237495',  # "NN" and "unknown"
    'Q111465669',  # "Margaret?"
    'Q105798946',  # "Jane|Maud", dated 85 years before her son
    'Q24239026',   # Thomas Rowney the younger, born 22 years before the man said to be his grandson
}
SAME = {'Q116193356': 'Q104502932'}  # Ralph Cock of Newcastle has two records, one for each daughter

# (child, 0 father or 1 mother): a new parent, or None where the dates cannot be right and nothing says which is wrong.
PARENTS = {
    ('Q76020011', 0): 'Q36708331',  # Elizabeth Rowney was the daughter of the elder Thomas Rowney
    ('Q75678860', 1): None, ('Q75492387', 1): None, ('Q75501434', 1): None, ('Q75497774', 1): None, ('Q75510398', 1): None,
    ('Q28092034', 1): 'jane-drummond', ('Q16212002', 1): 'amia-mallet',
    ('Q24260349', 0): 'ralph-hedworth', ('Q24260349', 1): 'eleanor-lambton', ('Q76036621', 1): 'helen-meldrum', ('Q116480451', 0): 'samuel-ayton',
}
# People Wikipedia names as parents but Wikidata does not hold: name, sex, father, source page.
EXTRA = {
    'jane-drummond': ('Jane', 'Drummond', 'F', 'maurice-drummond', 'Q28092034'),
    'maurice-drummond': ('Maurice', 'Drummond', 'M', None, 'Q28092034'),
    'amia-mallet': ('Amia', 'Mallet', 'F', None, 'Q16212002'),
    'ralph-hedworth': ('Ralph', 'Hedworth', 'M', None, 'Q24260349'),
    'eleanor-lambton': ('Eleanor', 'Lambton', 'F', 'henry-lambton', 'Q24260349'),
    'samuel-ayton': ('Samuel', 'Ayton', 'M', None, 'Q24260349'),
    'henry-lambton': ('Henry', 'Lambton', 'M', None, 'Q24260349'),
    'helen-meldrum': ('Helen', 'Meldrum', 'F', 'george-meldrum', 'Q24249674'),
    'george-meldrum': ('George', 'Meldrum', 'M', None, 'Q24249674'),
}
# given, surname, title, shown, known. None keeps what the script worked out.
NAMES = {
    'Q7259': ('Ada', 'Byron', 'Countess of Lovelace', 'Ada Lovelace', 'King'),
    'Q5679': ('George Gordon', 'Byron', '6th Baron Byron', 'Lord Byron', None),
    'Q272161': ('Anne Isabella', 'Milbanke', '11th Baroness Wentworth', 'Lady Byron', 'Byron'),
    'Q6217401': ('John', 'Byron', 'Captain', None, None),
    'Q63645174': ('Catherine', 'Gordon', '', None, 'Byron'),
    'Q26326946': ('Ralph', 'Milbanke', '6th Baronet', None, 'Noel'),
    'Q75271334': ('Judith', 'Noel', 'Lady Milbanke', None, 'Milbanke'),
    'Q507665': ('John', 'Byron', 'Vice-Admiral', None, None),
    'Q75271324': ('Sophia', 'Trevanion', '', None, 'Byron'),
    'Q5539820': ('George', 'Gordon', 'of Gight', None, None),
    'Q58824349': ('Frances', 'Berkeley', 'Baroness Byron', None, 'Byron'),
    'Q24249674': (None, None, 'of Glassaugh', None, None),
    'Q75940412': (None, None, 'of Glassaugh', None, None),
    'Q75404059': (None, None, 'of Glassaugh', None, None),
    'Q51881874': ('Juliana', 'Hicks', 'Viscountess Campden', None, 'Noel'),
    'Q18730229': (None, None, '2nd Viscount Campden', None, None),
    'Q74141891': ('Anne', 'Wentworth', '7th Baroness Wentworth', None, 'Lovelace'),
    'Q18811001': ('Julian', 'Arthur', '', None, 'Penn'),
    'Q6765325': ('Marion', 'Ogilvy', '', None, None),
    'Q1173680': ('David', 'Beaton', 'Cardinal, Archbishop of St Andrews', 'Cardinal Beaton', None),
    'Q75585229': ('David', 'Beaton', 'of Melgund', None, None),
    'Q104502923': ('Elizabeth', '', '', None, None),
    'Q76349076': (None, None, '', None, None),
    'Q76349075': ('Anne', '', '', None, None),
    'Q104502932': ('Ralph', 'Cock', 'of Newcastle', None, None),
    'Q104503283': ('Mary', 'Cary', '', None, None),
    'Q110519992': ('Thomasine', 'Bardfield', '', None, None),
    'Q111465687': ('Alexander', 'Gordon', 'of Strathavon', None, None),
    'Q5363584': (None, None, '2nd Countess of Moray', None, None),
    'Q61466985': (None, None, 'Countess of Gowrie', None, None),
    'Q75824639': (None, None, 'of Lesmoir', None, None),
    'Q28957316': ('Andrew', 'Nowell', '', None, None),
    'Q104502949': (None, None, 'of Highgate', None, None),
    'Q117268877': (None, None, 'of Exmouth and Pratshed', None, None),
    'Q76045072': ('Roger', 'le Strange', '', None, None),
    'Q18560096': ('Thomas', 'le Strange', '', None, None),
    'Q75934514': (None, None, 'of Touch', None, None),
    'Q75530230': ('Margaret', 'FitzWilliam', '', None, None), 'Q75468105': ('Mark', 'Milbanke', '1st Baronet', None, None), 'Q75468106': ('Elizabeth', 'Acclom', '', None, None),
    'Q105853650': (None, None, 'of Bristol', None, None), 'Q117268882': (None, None, 'of Ottery St Mary', None, None), 'Q105853672': ('Isabel', 'Ballero', '', None, None),
    'Q117268884': ('Emanuel', 'Drewe', 'of Keane', None, None), 'Q111465665': (None, None, '3rd of Birkenburn', None, None),
    'Q5609974': (None, None, '1st Earl of Cleveland', None, None),
}
# birth, death. '' removes a date that cannot be right or cannot be backed up, None keeps it.
DATES = {
    'Q6217401': ('1757', None), 'Q75467181': ('about 1730', None), 'Q116480451': (None, '1731'),  # her parents married in 1729 and her mother died in 1731
    'Q63645174': ('about 1764', None), 'Q507665': (None, '1 April 1786'),
    'Q26912277': ('about 1721', None), 'Q75271337': ('1725', None), 'Q58824349': ('5 April 1703', '13 September 1757'),
    'Q8006250': ('4 January 1670', None), 'Q24260349': ('1683', None), 'Q7526352': ('about 1695', None), 'Q96075629': ('about 1705', None),
    'Q8006248': ('1636', None), 'Q8005451': ('', None), 'Q51355073': ('about 1631', '26 November 1703'), 'Q24249674': ('5 November 1678', '23 December 1728'),
    'Q104502946': ('', None), 'Q75330482': (None, None), 'Q3181045': (None, 'August 1678'), 'Q16212002': (None, '1643'),
    'Q51881874': ('', None), 'Q5537846': ('about 1568', None), 'Q75549677': ('', None), 'Q5083026': ('about 1594', 'about 1660'),
    'Q6226401': ('about 1625', 'January 1688'), 'Q15436448': (None, '25 November 1670'), 'Q18730229': (None, 'March 1643'),
    'Q75678860': (None, ''), 'Q75678863': (None, ''), 'Q19605343': ('about 1562', None), 'Q7528625': (None, 'February 1623'),
    'Q18670728': (None, 'October 1607'), 'Q18012545': ('about 1593', None), 'Q7529868': (None, '25 July 1650'), 'Q76007817': ('', None),
    'Q53234290': ('', None), 'Q7527639': ('about 1526', None), 'Q5560924': ('before 1523', '4 February 1593'), 'Q75561754': ('', None),
    'Q18759320': ('', None), 'Q75960752': ('', None), 'Q18674261': (None, 'about 1605'), 'Q75901573': (None, ''), 'Q75261072': ('about 1562', None),
    'Q6233415': ('1529', '6 September 1572'), 'Q61466985': ('', ''), 'Q6143627': ('about 1565', '7 February 1592'), 'Q6765325': ('about 1495', '1575'),
    'Q75403501': ('', None), 'Q5363584': ('1565', None), 'Q75497780': (None, None),
}
# Place text -> name, latitude, longitude, country. Coordinates are Wikidata's.
PLACES = {
    'London, England': ('London', 51.5072, -.1275, 'United Kingdom'), 'Marylebone, London, England': ('Marylebone', 51.5177, -.147, 'United Kingdom'),
    'Missolonghi, Greece': ('Missolonghi', 38.3686, 21.4289, 'Greece'), 'Elemore Hall, County Durham, England': ('Elemore Hall', 54.7912, -1.4557, 'United Kingdom'),
    'Valenciennes, France': ('Valenciennes', 50.3581, 3.5233, 'France'), 'Seaham, County Durham, England': ('Seaham', 54.84, -1.34, 'United Kingdom'),
    'Hucknall, Nottinghamshire, England': ('Hucknall', 53.0339, -1.2013, 'United Kingdom'), 'Plymouth, Devon, England': ('Plymouth', 50.3714, -4.1422, 'United Kingdom'),
    'Newstead Abbey, Nottinghamshire, England': ('Newstead Abbey', 53.0784, -1.1929, 'United Kingdom'), 'Bruton, Somerset, England': ('Bruton', 51.1134, -2.4528, 'United Kingdom'),
    'Caerhays, Cornwall, England': ('Caerhays', 50.2398, -4.8465, 'United Kingdom'), 'Leicester, England': ('Leicester', 52.6361, -1.1331, 'United Kingdom'),
    'Dublin, Ireland': ('Dublin', 53.3497, -6.2603, 'Ireland'), 'Nettlestead, Suffolk, England': ('Nettlestead', 52.1064, 1.0519, 'United Kingdom'),
    'Toddington, Bedfordshire, England': ('Toddington', 51.95, -.53, 'United Kingdom'), 'Colwick, Nottinghamshire, England': ('Colwick', 52.957, -1.09, 'United Kingdom'),
    'Milton Hall, Northamptonshire, England': ('Milton Hall', 52.5844, -.3117, 'United Kingdom'), 'Clapton in Gordano, Somerset, England': ('Clapton in Gordano', 51.4625, -2.755, 'United Kingdom'),
    'Clayton, Lancashire, England': ('Clayton', 53.4853, -2.1783, 'United Kingdom'), 'Rochdale, Lancashire, England': ('Rochdale', 53.6136, -2.161, 'United Kingdom'),
    'Barton Blount, Derbyshire, England': ('Barton Blount', 52.91, -1.692, 'United Kingdom'), 'Biggar, Scotland': ('Biggar', 55.6221, -3.5158, 'United Kingdom'),
    'Fife, Scotland': ('Fife', 56.25, -3.2, 'United Kingdom'), 'St Andrews Castle, Fife, Scotland': ('St Andrews Castle', 56.3422, -2.7901, 'United Kingdom'),
    'Edinburgh, Scotland': ('Edinburgh', 55.9533, -3.1892, 'United Kingdom'), 'Hunstanton, Norfolk, England': ('Hunstanton', 52.93, .48, 'United Kingdom'),
    'Fotheringhay Castle, Northamptonshire, England': ('Fotheringhay Castle', 52.5242, -.4357, 'United Kingdom'),
}
AT = {k: next(t for t in PLACES if t.startswith(n)) for k, n in {
    'Q84': 'London', 'Q123634': 'Marylebone', 'Q179351': 'London', 'Q642810': 'Missolonghi', 'Q163795': 'Valenciennes', 'Q1633759': 'Hucknall', 'Q1819331': 'Newstead', 'Q7019849': 'Newstead',
    'Q741415': 'Bruton', 'Q5016894': 'Caerhays', 'Q83065': 'Leicester', 'Q1761': 'Dublin', 'Q1990544': 'Nettlestead', 'Q749261': 'Toddington', 'Q1818059': 'Colwick', 'Q6861132': 'Milton',
    'Q2358827': 'Clapton', 'Q5130147': 'Clayton', 'Q474605': 'Rochdale', 'Q2672888': 'Barton', 'Q3250089': 'Biggar', 'Q201149': 'Fife', 'Q2287936': 'St Andrews', 'Q23436': 'Edinburgh', 'Q617188': 'Hunstanton'}.items()}
# Places nothing backed up, or that Wikipedia puts right.
BORN_AT = {'Q272161': 'Elemore Hall, County Durham, England', 'Q63645174': ''}
DIED_AT = {'Q63645174': '', 'Q8006250': 'Newstead Abbey, Nottinghamshire, England', 'Q5083026': '', 'Q7324521': '', 'Q8009105': '', 'Q1173680': 'St Andrews Castle, Fife, Scotland'}

NOTES = {
    'Q7259': 'Named Augusta Ada, after her father’s half-sister, but always called Ada. She wrote the notes that are often called the first published computer program, for a machine that was never built.',
    'Q5679': 'The poet who said he woke one morning and found himself famous. He never saw his daughter again after she was five weeks old.',
    'Q272161': 'She loved mathematics, founded a school in Ealing, and made sure her daughter was taught numbers rather than poetry.',
    'Q6217401': 'An army captain who spent money far faster than he had it. He died in France at 34 when his son was three.',
    'Q26326946': 'Member of Parliament for County Durham, who backed ending the slave trade. He changed his surname from Milbanke to Noel in 1815.',
    'Q75271334': 'She inherited her brother’s Leicestershire estates in 1815, and the family took the surname Noel to go with them.',
    'Q507665': 'Sailors called him Foul-Weather Jack. He was shipwrecked off Chile at 17 and later sailed round the world in under two years.',
    'Q75271324': 'She married her first cousin, John Byron. Their mothers were sisters, so the Berkeley family appears twice in this wheel.',
    'Q26912277': 'A colonel of the North York Militia. The Prime Minister Lord Melbourne was his grandson.',
    'Q74142528': 'He took over his father’s title at 17, went to Eton, and later chaired committees in the House of Lords.',
    'Q8006250': 'A courtier who painted landscapes. He was 50 when he married Frances Berkeley, his third wife, who was 17.',
    'Q58824349': 'One of 21 women who signed the petition that led to London’s Foundling Hospital. Hogarth painted her.',
    'Q28092034': 'A Cornish Member of Parliament who rebuilt the family house at Caerhays and laid out its gardens.',
    'Q24260349': 'He owned coal mines in Durham and sat in Parliament for 34 years.',
    'Q75502957': 'His father was a Davidson, but he carried his mother’s surname, Gordon, with the Gight estate.',
    'Q8005451': 'He appears twice in this wheel, because two of his daughters are ancestors of Lord Byron.',
    'Q24249674': 'A Scottish army officer and Member of Parliament who collected books.',
    'Q8006248': 'He succeeded as Lord Byron and wrote poetry, a century before the famous one.',
    'Q7324521': 'He fought for Charles I in the Civil War.',
    'Q3181045': 'A royalist soldier who helped found the colony of New Jersey with Sir George Carteret.',
    'Q6260435': 'Speaker of the Irish House of Commons, and Attorney General for Ireland.',
    'Q16212002': 'A royalist officer, killed at the siege of Bristol.',
    'Q6226401': 'A soldier who served under General Monck and played a part in bringing back Charles II.',
    'Q36708331': 'Member of Parliament for Oxford.',
    'Q15436448': 'The Lovelace in Ada’s name comes from his family. Her husband chose the title in 1838 because she was descended from these barons.',
    'Q74141891': 'A baroness in her own right. The Wentworth title passed down to Ada’s mother.',
    'Q4758384': 'A London merchant who sat in Parliament in 1654.',
    'Q6260433': 'A lawyer who was Master of the Rolls in Ireland.',
    'Q4857643': 'A cloth merchant who became a viscount.',
    'Q8019243': 'A logician who ran Trinity College Dublin for 18 years.',
    'Q8013999': 'He served both Elizabeth I and James I at court.',
    'Q18526368': 'A Scottish judge, best known now for his diary.',
    'Q7327465': 'The first Lord Lovelace, a soldier and Member of Parliament.',
    'Q5609974': 'A royalist general in the Civil War.',
    'Q7529868': 'He refounded the grammar school at Market Bosworth in 1601.',
    'Q7527639': 'Known as Little Sir John with the Great Beard.',
    'Q8009105': 'Lord Deputy of Ireland, and governor of the castle where Mary, Queen of Scots was executed.',
    'Q5560924': 'A lawyer who was Attorney General for more than twenty years under Elizabeth I.',
    'Q18811001': 'A moneylender who ran her own businesses and owned land in London and Bristol.',
    'Q7613963': 'A judge who became Lord Advocate of Scotland.',
    'Q18575906': 'Lord Treasurer of Scotland.',
    'Q1173680': 'The last Scottish cardinal before the Reformation. He was killed in his own castle.',
    'Q6765325': 'For years the partner of Cardinal Beaton, who as a churchman could not marry.',
    'Q5154074': 'A courtier and scholar who helped other scholars with his money.',
    'Q6143627': 'Murdered in a feud, and remembered in the ballad The Bonnie Earl of Moray.',
    'Q7114512': 'Lieutenant of the Tower of London for about twenty years.',
    'Q3009522': 'He was in command at Calais when England lost it in 1558.',
    'Q7529773': 'A courtier to Henry VIII and Edward VI.',
}
EVENTS = {
    'Q7259': [('Meets Charles Babbage', '5 June 1833', 'London, England', 'She was 17. Later that month he showed her part of his calculating machine.'),
              ('Marriage', '8 July 1835', '', 'To William, Lord King, who became Earl of Lovelace in 1838.'),
              ('Publishes her Notes', 'September 1843', 'London, England', 'Seven notes on Babbage’s Analytical Engine. The last sets out, step by step, how it could work out Bernoulli numbers.'),
              ('Burial', '', 'Hucknall, Nottinghamshire, England', 'Beside her father, as she had asked.')],
    'Q5679': [('Speaks up for the machine breakers', '27 February 1812', 'London, England', 'His first speech in the House of Lords opposed the death penalty for Nottinghamshire textile workers who broke machines.')],
    'Q6217401': [('Baptism', '17 March 1757', 'Plymouth, Devon, England', '')],
    'Q507665': [('Shipwrecked', '14 May 1741', '', 'HMS Wager was lost off the coast of Chile. He was one of the few who got home.'),
                ('Sails round the world', 'between 1764 and 1766', '', 'As captain of HMS Dolphin, the first to do it in under two years.')],
    'Q8009105': [('Execution of Mary, Queen of Scots', '1587', 'Fotheringhay Castle, Northamptonshire, England', 'He was governor of the castle and oversaw it.')],
}
# (father, mother): date, place. These win over Wikidata's.
WEDDINGS = {('Q5679', 'Q272161'): ('2 January 1815', 'Seaham, County Durham, England'), ('Q6217401', 'Q63645174'): ('May 1785', ''), ('Q26326946', 'Q75271334'): ('9 January 1777', ''),
            ('Q507665', 'Q75271324'): ('8 September 1748', ''), ('Q74142528', 'Q75271337'): ('20 July 1744', ''), ('Q8006250', 'Q58824349'): ('3 December 1720', ''),
            ('Q24260349', 'Q116480451'): ('14 August 1729', ''), ('Q28092034', 'Q96075629'): ('29 March 1726', ''), ('Q26912277', 'Q75467181'): ('', ''), ('Q16274780', 'Q75411866'): ('26 September 1631', '')}

# Portraits, all looked at by eye: file on Wikimedia Commons, middle of the face and width of the square (all as parts of the
# picture's height), when it was made, who made it if the page's own wording is clumsy.
# Commons gives Thomas Rowney's to Peter Lely, who died when Rowney was twelve.
PORTRAITS = {
    'Q7259': ('Ada Lovelace daguerreotype by Antoine Claudet 1843 - cropped.png', .42, .30, .58, 'about 1843', None),
    'Q5679': ('Byron 1813 by Phillips.jpg', .405, .26, .42, '1813', None),
    'Q272161': ('Annabella Byron (1792-1860).jpg', .47, .285, .46, '1812', None),
    'Q63645174': ('Byronmother.jpg', .405, .285, .46, '', None),
    'Q507665': ('John Byron-Joshua Reynolds-1759.jpg', .39, .30, .43, '1759', None),
    'Q26912277': ('James Northcote - Sir Ralph Milbanke, Bt., in the Uniform of the Yorkshire (North Riding) Militia - Google Art Project.jpg', .385, .305, .36, '1784', None),
    'Q58824349': ('Frances Lady Byron.png', .335, .165, .21, '1736', None),
    'Q3181045': ('1stLordBerkeley.jpg', .45, .30, .52, '', None),
    'Q75420539': ('Caspar Netscher Portrait of Jane Yarner Temple 1671.jpg', .34, .26, .35, '1671', None),
    'Q6260435': ('Caspar Netscher Portrait of Sir John Temple 1671.jpg', .365, .32, .40, '1671', None),
    'Q36708331': ('Thomas Rowney the Elder (1668–1727), High Sheriff of Oxfordshire (1691), MP for Oxford (1695–1722).jpg', .40, .205, .38, '', 'Unknown artist'),
    'Q15436448': ('British (English) School - John Lovelace (1616–1670), 2nd Baron Lovelace - 609049 - National Trust.jpg', .42, .235, .36, '1670', 'Unknown artist, English School'),
    'Q4857643': ('Baptisthicks.jpg', .315, .15, .23, 'about 1610', None),
    'Q7327465': ('John de Gritz Richard of Lovelace.jpg', .355, .18, .35, '', None),
    'Q7527639': ('John Byron d. 1600.jpeg', .41, .255, .46, 'about 1599', 'Unknown artist'),
    'Q75782785': ('Anne, Lady Pope with her children by Marcus Gheeraerts the Younger.jpg', .30, .14, .20, '1596', None),
    'Q7613963': ('First Earl of Haddington.jpg', .385, .32, .54, '', 'Unknown artist, printed in William Fraser’s Memorials of the Earls of Haddington'),
    'Q18575906': ('Portrait of Alexander, 4th Lord Elphinstone.jpg', .245, .13, .24, 'about 1626', 'Unknown artist, Scottish School'),
    'Q1173680': ('Cardinal David Beaton.jpg', .46, .33, .54, '', 'Unknown artist, 18th century copy'),
    'Q18560096': ('Sir Thomas Strange by Hans Holbein the Younger.jpg', .50, .30, .58, 'about 1536', None),
    'Q3009522': ('Thomas Wentworth, 2nd Baron Wentworth from NPG.jpg', .345, .195, .36, '1568', 'Unknown artist'),
}

STORY = {
    'title': 'The first programmer and her family',
    'intro': 'How a poet’s daughter came to write a program for a computer nobody had built.',
    'chapters': [
        {'id': 'poet', 'title': 'Five weeks with her father', 'when': '1815 to 1824', 'body': [
            '[[Q7259|Ada]] was born in London in December 1815, the daughter of [[Q5679|Lord Byron]], one of England’s most famous poets, and [[Q272161|Annabella Milbanke]]. '
            'When the baby was five weeks old, her mother took her home to her own parents.[^wp-Q7259] Byron left England in April 1816 and never came back.[^wp-Q5679] '
            'He died in Greece when Ada was eight.[^wp-Q7259]']},
        {'id': 'babbage', 'title': 'Numbers, not poems', 'when': '1833', 'body': [
            'Her mother feared Ada would inherit Byron’s dark moods, so she had her taught science and mathematics.[^wp-Q272161] In June 1833, aged 17, Ada met the inventor Charles Babbage. '
            'Later that month he invited her to see part of the calculating machine he was building. She was fascinated, and went back as often as she could. He came to call her the Enchantress of Number.[^wp-Q7259]']},
        {'id': 'name', 'title': 'Where the name comes from', 'when': '1838', 'body': [
            'Ada was born a Byron. She married William King in 1835, and three years later he was made an earl. They chose the name Lovelace because Ada was descended from the Barons Lovelace, whose title had died out.[^wp-Q7259] '
            'You can find them in this wheel, on her mother’s side: [[Q15436448|John, the second baron]], is seven generations back, and his father [[Q7327465|Richard]] was the first.[^wp-Q7327465]']},
        {'id': 'notes', 'title': 'Seven notes', 'when': '1843', 'body': [
            'Babbage was now planning a bigger machine, the Analytical Engine. Ada translated a French article about it, then added seven notes of her own, about three times as long as the article. '
            'The last explained step by step how the machine could work out a list called the Bernoulli numbers. It is often called the first published computer program. The machine was never finished.[^wp-Q7259]']},
    ],
}

# ---------- fetching ----------

def web(url):
    for turn in range(7):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'make-example.py/1.0'}), timeout=60).read()
        except Exception as e:
            print('waiting:', e, file=sys.stderr); time.sleep(8 * (turn + 1))
    raise SystemExit('gave up on ' + url)

def api(host, **q):
    d = json.loads(web(f'https://{host}/w/api.php?' + urllib.parse.urlencode({**q, 'format': 'json', 'formatversion': 2}))); time.sleep(1.2)
    if 'error' in d: raise SystemExit(d['error'].get('info'))
    return d

def entities(ids):
    out = {}
    for i in range(0, len(ids), 50):
        out.update(api('www.wikidata.org', action='wbgetentities', ids='|'.join(ids[i:i + 50]), props='claims|labels|sitelinks', languages='en|mul|fr|de', sitefilter='enwiki')['entities'])
    return out

def statements(e, prop):
    all_ = [s for s in e.get('claims', {}).get(prop, []) if s['mainsnak'].get('snaktype') == 'value' and s.get('rank') != 'deprecated']
    return [s for s in all_ if s.get('rank') == 'preferred'] or all_

value = lambda s: s['mainsnak']['datavalue']['value']
first = lambda e, prop: next((value(s).get('id') for s in statements(e, prop)), None)

def words(v):
    y, m, d = (int(x) for x in re.match(r'\+0*(\d+)-(\d\d)-(\d\d)', v['time']).groups())
    if v['precision'] < 9: return ''
    if v['precision'] >= 11 and m and d: return f'{d} {MONTHS[m - 1]} {y}'
    return f'{MONTHS[m - 1]} {y}' if v['precision'] == 10 and m else str(y)

def date(e, prop):
    """The best supported date: the most exact one, then the one with most sources."""
    best = sorted(statements(e, prop), key=lambda s: (-value(s)['precision'], -len(s.get('references', []))))
    if not best: return ''
    text, q = words(value(best[0])), best[0].get('qualifiers', {})
    circa = any(x.get('datavalue', {}).get('value', {}).get('id') == 'Q5727902' for x in q.get('P1480', []))
    return 'about ' + text[-4:] if text and circa else text

def condense(q, e, gen):
    label = next((e['labels'][k]['value'] for k in ('en', 'mul', 'fr', 'de') if k in e.get('labels', {})), '')
    weds = {}
    for s in statements(e, 'P26'):
        when = next((words(x['datavalue']['value']) for x in s.get('qualifiers', {}).get('P580', []) if x.get('datavalue')), '')
        if when: weds[value(s)['id']] = when
    return {'gen': gen, 'name': label, 'f': first(e, 'P22'), 'm': first(e, 'P25'), 'sex': {'Q6581097': 'M', 'Q6581072': 'F'}.get(first(e, 'P21'), ''), 'b': date(e, 'P569'), 'd': date(e, 'P570'),
            'bpl': first(e, 'P19'), 'dpl': first(e, 'P20'), 'weds': weds, 'wiki': e.get('sitelinks', {}).get('enwiki', {}).get('title')}

def fetch_people():
    people, layer = {}, [ROOT]
    for gen in range(DEEPEST + 1):
        for q, e in entities(layer).items(): people[q] = condense(q, e, gen)
        layer = list(dict.fromkeys(x for q in layer for x in (people[q]['f'], people[q]['m']) if x and x not in people))
        print('generation', gen, len(people), file=sys.stderr)
    return people

def cached(name, make):
    path = CACHE / name
    if not path.exists(): CACHE.mkdir(parents=True, exist_ok=True); path.write_text(json.dumps(make(), ensure_ascii=False, indent=1))
    return json.loads(path.read_text())

# ---------- names, dates and photos ----------

def split_name(label):
    n = re.sub(r'^(Sir|Lady|Lord)\s+(?=\S+ \S)', '', label)
    n = re.sub(r'\s*\(.*?\)|\?', '', n).strip()
    m = re.match(r'(.+?)(?:, | of )(.*)$', n); title = ''
    if m: n, title = m[1], n[len(m[1]):].strip(', ')
    title = re.sub(r',?\s*\b(younger|Yr\.)\s*', '', title); title = re.sub(r'\bBt\.?', 'Baronet', title)
    if re.match(r'\d+(st|nd|rd|th) of ', title) is None: title = re.sub(r', .*(\d+(st|nd|rd|th) of )', r', \1', title)
    title = title.replace('&', 'and').replace('Mdx', 'Middlesex').replace('Lincs', 'Lincolnshire').replace('younger of', 'of').replace('Seaton-Delaval', 'Seaton Delaval')
    w = n.split(); k = len(w) - 1
    while k > 1 and w[k - 1].lower() in ('le', 'de', 'of'): k -= 1
    return (' '.join(w[:k]), ' '.join(w[k:]), title) if len(w) > 1 else (n, '', title)

year = lambda t: int(m[0]) if (m := re.search(r'\d{4}', t or '')) else None

def plain(meta, key): return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', meta.get(key, {}).get('value', ''))).split())

def portraits(used):
    from PIL import Image
    wanted = {q: v for q, v in PORTRAITS.items() if q in used}; names = [v[0] for v in wanted.values()]
    def look():
        out = {}
        for i in range(0, len(names), 25):
            for p in api('commons.wikimedia.org', action='query', prop='imageinfo', iiprop='extmetadata|url|size', iiurlwidth=960, titles='|'.join('File:' + n for n in names[i:i + 25]))['query']['pages']:
                out[p['title'][5:]] = p['imageinfo'][0]
        return out
    info, docs, total = cached('pictures.json', look), [], 0
    for q, (name, cx, cy, side, made, author) in wanted.items():
        i = info[name]; meta = i['extmetadata']; licence = plain(meta, 'LicenseShortName')
        if licence not in ('Public domain', 'CC0'): raise SystemExit(f'{name} is {licence}')
        path = CACHE / (q + '.img')
        if not path.exists(): path.write_bytes(web(i.get('thumburl') or i['url'])); time.sleep(1.5)
        im = Image.open(path).convert('RGB'); s = side * im.height; x = min(max(0, cx * im.height - s / 2), im.width - s); y = max(0, cy * im.height - s / 2)
        im = im.resize((256, 256), Image.LANCZOS, box=(x, y, x + s, y + s))
        for quality in range(86, 40, -4):
            buf = io.BytesIO(); im.save(buf, 'JPEG', quality=quality, optimize=True, progressive=True)
            if buf.tell() < 15500: break
        total += buf.tell()
        docs.append({'q': q, 'made': made, 'src': 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode(),
                     'credit': {'author': author or re.sub(r'\s*\(.*?\)$', '', plain(meta, 'Artist')), 'licence': licence, 'page': i['descriptionurl'],
                                'licenceUrl': 'https://creativecommons.org/publicdomain/' + ('zero/1.0/' if licence == 'CC0' else 'mark/1.0/')}})
    print(len(docs), 'portraits,', total // 1024, 'kB')
    return docs

# ---------- putting it together ----------

def build():
    raw = cached('people.json', fetch_people)
    use = {q: p for q, p in raw.items() if q not in LEAVE_OUT and q not in SAME}
    people, order, layer = {}, [], [ROOT]
    wiki = {q: raw[q]['wiki'] for q in use if raw[q]['wiki'] and raw[q]['wiki'] != 'Lord Byron' or q == 'Q5679'}
    wiki['Q5539820'] = None  # its page only points at Lord Byron's
    drops = []
    def person(q):
        if q in EXTRA:
            given, surname, sex, father, page = EXTRA[q]
            return {'id': q, 'given': given, 'surname': surname, 'title': '', 'sex': sex, 'living': False, 'parents': [father, None], 'sources': ['wp-' + page]}
        r = use[q]; given, surname, title = split_name(r['name']); fix = NAMES.get(q, (None,) * 5)
        p = {'id': q, 'given': given if fix[0] is None else fix[0], 'surname': surname if fix[1] is None else fix[1], 'title': title if fix[2] is None else fix[2]}
        if fix[3]: p['shown'] = fix[3]
        if fix[4]: p['known'] = fix[4]
        p.update(sex=r['sex'], living=False)
        b, d = (old if new is None else new for old, new in zip((r['b'], r['d']), DATES.get(q, (None, None))))
        for key, when, where in (('birth', b, BORN_AT.get(q, AT.get(r['bpl'], ''))), ('death', d, DIED_AT.get(q, AT.get(r['dpl'], '')))):
            if when or where: p[key] = {k: v for k, v in (('date', when), ('place', where)) if v}
        par = []
        for s, k in enumerate('fm'):
            o = PARENTS[q, s] if (q, s) in PARENTS else SAME.get(r[k], r[k])
            par.append(o if o in EXTRA or o in use else None)
        p['parents'] = par
        if q in EVENTS: p['events'] = [{k: v for k, v in zip(('type', 'date', 'place', 'text'), e) if v} for e in EVENTS[q]]
        if q in NOTES: p['notes'] = NOTES[q]
        p['sources'] = [q] + (['wp-' + q] if wiki.get(q) and (q in NOTES or q in DATES or r['gen'] <= 4) else [])
        return p
    while layer:  # everybody who can be reached, before the ages are checked
        nxt = []
        for q in layer:
            if q in people: continue
            people[q] = person(q); order.append(q); nxt += [x for x in people[q]['parents'] if x]
        layer = nxt
    # Anybody whose ages still cannot be right loses the link, and whoever was only reachable through it.
    for q in order:
        p = people[q]
        for s, o in enumerate(p['parents']):
            if not o: continue
            c, a, z = year(p.get('birth', {}).get('date')), year(people[o].get('birth', {}).get('date')), year(people[o].get('death', {}).get('date'))
            if c and ((a and not 14 <= c - a <= (72, 50)[s]) or (z and c > z + 1 - s)): p['parents'][s] = None; drops.append((q, o))
    depth, layer = {ROOT: 0}, [ROOT]
    for _ in range(DEEPEST):
        layer = [o for q in layer for o in people[q]['parents'] if o and o not in depth and not depth.update({o: depth[q] + 1})]
    out = [people[q] for q in sorted(depth, key=lambda q: depth[q])]
    for p in out: p['parents'] = [o if o in depth else None for o in p['parents']]
    couples = dict.fromkeys(tuple(p['parents']) for p in out if all(p['parents']))
    for f, m in couples:
        when, where = WEDDINGS.get((f, m)) or (use.get(f, {}).get('weds', {}).get(m) or use.get(m, {}).get('weds', {}).get(f) or '', '')
        married = {k: v for k, v in (('date', when), ('place', where)) if v}
        kids = [year(p.get('birth', {}).get('date')) for p in out if p['parents'] == [f, m]]
        if when and (f, m) not in WEDDINGS and any(k and not 0 <= k - year(when) <= 30 for k in kids): married = {}
        people[f].setdefault('partners', []).append({'id': m, **({'married': married} if married else {})})
    docs = []
    for d in portraits(depth):
        q = d['q']; p = people[q]; name = p.get('shown') or f"{p['given']} {p['surname']}"; p['photo'] = 'portrait-' + q
        rank = p['title'] if re.match(r'\d', p['title']) and not p.get('shown') else ''  # there are several John Byrons
        full = 'Vice-Admiral John Byron' if q == 'Q507665' else 'John Byron, died 1600' if q == 'Q7527639' else ', '.join(filter(None, (name, rank)))
        docs.append({k: v for k, v in {'id': 'portrait-' + q, 'title': full, 'src': d['src'], 'w': 256, 'h': 256, 'date': d['made'], 'caption': f'Portrait of {full}', 'people': [q], 'credit': d['credit']}.items() if v})
    cited = dict.fromkeys(s for p in out for s in p['sources'])
    cited.update(dict.fromkeys(re.findall(r'\[\^([\w-]+)\]', json.dumps(STORY))))
    label = lambda q: f"{people[q]['given']} {people[q]['surname']}".strip() if q in people else raw[q]['name']
    sources = [{'id': s, 'title': 'Wikipedia: ' + raw[s[3:]]['wiki'], 'publisher': 'Wikimedia Foundation', 'url': 'https://en.wikipedia.org/wiki/' + urllib.parse.quote(raw[s[3:]]['wiki'].replace(' ', '_'), safe="(),'")} if s.startswith('wp-')
               else {'id': s, 'title': 'Wikidata: ' + label(s), 'publisher': 'Wikimedia Foundation', 'url': 'https://www.wikidata.org/wiki/' + s} for s in cited]
    texts = {x.get('place') for p in out for x in [p.get('birth', {}), p.get('death', {}), *p.get('events', []), *(m.get('married', {}) for m in p.get('partners', []))]} - {None}
    places = {t: dict(zip(('name', 'lat', 'lon', 'country'), v)) for t, v in PLACES.items() if t in texts}
    data = {'format': 'kinwheel/1', 'title': 'Ada Lovelace', 'fileId': 'example-ada', 'rootId': ROOT, 'example': True, 'savedAt': '2026-12-23T12:00:00Z', 'sources': sources, 'people': out, 'documents': docs, 'places': places, 'story': STORY}
    return data, depth, drops

def write(data):
    """One person, source or picture to a line, so changes are easy to read."""
    line = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
    parts = [f'"{k}":[\n' + ',\n'.join(map(line, v)) + '\n]' if isinstance(v, list) else f'"{k}":{line(v)}' for k, v in data.items()]
    (HERE / 'data' / 'example.json').write_text('{' + ',\n'.join(parts) + '}\n')

def credits(data):
    rows = '\n'.join(f"| {d['title']} | {d['credit']['author']} | {d.get('date', '')} | [{d['credit']['licence']}]({d['credit']['licenceUrl']}) | [Original]({d['credit']['page'].replace('(', '%28').replace(')', '%29')}) |" for d in data['documents'])
    (HERE / 'CREDITS.md').write_text(f"""# Credits

## The example family

Names, dates and family links for Ada Lovelace and the people above her come from [Wikidata](https://www.wikidata.org/wiki/Q7259), which is
[CC0](https://creativecommons.org/publicdomain/zero/1.0/). They were then corrected by hand, using Wikipedia for the nearest generations.
`tools/make-example.py` holds every correction. Notes, events and the story are written for Kinwheel. The facts behind them
come from the Wikipedia pages listed beside each person. The furthest generations rest on Wikidata alone, so treat them as a starting point.

## Portraits

All from Wikimedia Commons, cropped to the face and made smaller.

| Person | Artist | Made | Licence | Picture |
|---|---|---|---|---|
{rows}

## Map and towns

- Map shapes: [Natural Earth](https://www.naturalearthdata.com/), public domain.
- Town names and positions: [GeoNames](https://www.geonames.org/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), shortened for this page.
- Places in the example family: Wikidata, CC0.

## Lettering

- [Besley](https://github.com/indestructible-type/Besley), by Owen Earl, [SIL Open Font Licence 1.1](https://openfontlicense.org/).
- [Libre Franklin](https://github.com/impallari/Libre-Franklin), by Impallari Type, [SIL Open Font Licence 1.1](https://openfontlicense.org/).
""")

def check(data, depth, drops):
    by = {p['id']: p for p in data['people']}; bad = []
    ids = {s['id'] for s in data['sources']}
    for p in data['people']:
        if not (p['given'] or p['surname']) or re.search(r'[|?]|\bNN\b|unknown', p['given'] + p['surname'] + p['title']): bad.append(('name', p['id']))
        b, d = year(p.get('birth', {}).get('date')), year(p.get('death', {}).get('date'))
        if b and d and not 0 <= d - b <= 95: bad.append(('life', p['id'], d - b))
        for s, o in enumerate(p['parents']):
            if o is None: continue
            if o not in by: bad.append(('missing parent', p['id'], o)); continue
            if by[o]['sex'] != 'MF'[s]: bad.append(('sex', o))
            a, z = year(by[o].get('birth', {}).get('date')), year(by[o].get('death', {}).get('date'))
            if a and b and not 14 <= b - a <= 72: bad.append(('age', p['id'], o, b - a))
            if z and b and b > z + 1: bad.append(('born after death', p['id'], o))
        if any(s not in ids for s in p['sources']): bad.append(('source', p['id']))
    def loops(q, path):
        if q in path: bad.append(('loop', q)); return
        for o in by[q]['parents']:
            if o in by: loops(o, path | {q})
    loops(ROOT, frozenset())
    print(len(by), 'people, links dropped for ages:', drops); print('by generation', [list(depth.values()).count(g) for g in range(max(depth.values()) + 1)])
    print(len(data['sources']), 'sources,', len(data['places']), 'places,', sum(len(p.get('events', [])) for p in by.values()), 'events,', sum('notes' in p for p in by.values()), 'notes'); print('problems:', bad or 'none')

if __name__ == '__main__':
    data, depth, drops = build(); write(data); credits(data); check(data, depth, drops)
