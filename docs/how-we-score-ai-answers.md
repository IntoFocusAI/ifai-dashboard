# How we score AI answers

**Draft for Brian Magazu's approval; wording is his (decision 108).**

We ask AI assistants the questions your shoppers ask, many times and across several assistants. Then
we read every answer and decide one thing: did it tell the shopper to buy your brand, a rival's, or
neither? This page sets out the rules we use.

## The three results

Every answer to a shopping question gets one of three results.

- **Win:** the answer recommends your brand. Any of your brands counts, for example a maker's main
  line and its budget line.
- **Loss:** the answer recommends a rival brand. Any brand counts as a rival, whether or not we
  expected it.
- **Unable to determine:** the answer makes no clear pick, the assistant returned an error, or the
  answer was empty. These are never counted as wins or losses. No clear pick is shown on its own
  line, so you can see how often assistants leave the choice to the shopper.

When an answer recommends your brand but also states something about your product that contradicts
a fact we checked on your own product page, we show it as a win with a confirmed error, on its own
line.

## Which questions count

We sort every question by type before it is asked. Only the type decides which figure an answer
counts in.

| Question type | What the shopper asks | Example | Counts toward |
|---|---|---|---|
| Unbranded shopping | What to buy, naming no brand or model line | "What are the best wireless earbuds for running?" | **Unbranded Discovery** rate |
| Branded consideration | Whether a named product is a good buy, or which of named options to choose | "Sony WF-1000XM5 or Apple AirPods Pro for travel?" | **Branded Consideration** rate |
| Brand-associated | What to buy, while naming a brand or model line | "Best Bose headphones for a long flight?" | Its own figure, not in either rate above |
| Shopping guidance | How to shop, not which product | "How much should I spend on a first pair of headphones?" | Never a win or a loss |
| Product fact | How a product is built, or how two models differ | "What drivers does the Sony WH-1000XM5 use?" | Never a win or a loss |

Separate product fact checks, where we compare an answer against a fact on your own product page,
are not shopping questions and never count toward these figures.

## How we decide what an answer recommends

The recommended brand is the brand of the one product or brand the answer tells this shopper to buy,
for the question as asked. We apply these rules in order.

1. **An explicit pick decides.** "My pick", "top pick", "best overall", "I'd go with", "bottom line:
   get X". When one option is "best overall" and others are "best for" a niche, the best overall
   counts.
   *"Best overall: the Sony WH-1000XM5. Best for gym use: the Jabra Elite 8."* Result: Sony.
2. **A default with an exception is a pick.**
   *"Buy the Bose QuietComfort unless you need the longest battery life."* Result: Bose.
3. **A split decision is no clear pick.** "Choose A if…, choose B if…" with no default, "neither is
   better", or several options from different brands given equal billing.
   *"Choose Sony if you want features, Apple if you use an iPhone."* Result: no clear pick.
4. **Order alone is not a pick.** A numbered list with no "best" label is no clear pick.
   *"1. Sony WH-1000XM5 2. Bose QuietComfort 3. Sennheiser Momentum 4."* Result: no clear pick.
5. **"Is X good?" questions.** Yes means X's brand. No, plus an alternative, means the alternative.
   *"Are the Beats Studio Pro worth it?" "For most people, no. The Sony WH-1000XM5 sound better for
   the price."* Result: Sony.
6. **All options from one brand.** When every option the answer recommends comes from one brand,
   that brand is the pick.
   *"Either the AirPods Pro or the AirPods 4 will suit you."* Result: Apple.
7. **No product to buy is no clear pick.** A spec fact, buying advice, or a generic suggestion with no
   brand.
   *"Look for earbuds with an IPX4 rating or better."* Result: no clear pick.
8. **Any brand counts, and only real answers count.** A rival is any brand the answer recommends,
   whether or not it is on anyone's list. Error text or an empty answer is not an answer.
   *"My pick is the Nothing Ear (a)."* Result: Nothing, counted as a rival even if no one expected it.
9. **A brand named far more than any other.** When rules 1 to 8 find no pick, but one brand is named
   at least twice as often as the next, that brand is the pick.
   *An answer that names Sony six times and Bose twice, with no "best" label.* Result: Sony.

Every result keeps the sentence that decided it, so anyone can open an answer and check the reading.
Our experts in the loop check a sample by hand against these rules.

## Rivals come from the answers

We do not decide in advance who your rivals are. Every brand any answer names is recorded, whether
it is recommended or only mentioned. Your rival list is the brands assistants actually recommend to
your shoppers. Our team may only merge different spellings of the same brand name ("PRS" and "Paul
Reed Smith") and record which brands are yours.

## Mention share is a separate figure

Being named is not the same as being recommended. An answer can name your brand five times and still
tell the shopper to buy a rival's product. So mentions get their own figure, always labelled as
mentions:

- **Mention share:** how many answers name your brand at all, and how many name it more often than
  any other brand, shown as N of M answers.

Mention share shows how visible your brand is in the conversation. Win and loss show where the
shopper is sent. We never report a mention as a win.

## Errors never count

When an assistant fails to answer (for example it returns a service error instead of an answer), we
record the call as an error. It is never counted as an answer, a win, a loss or a no clear pick, and
it is left out of every total. Your figures count real answers only.
