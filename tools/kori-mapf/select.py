import prepare as p
w='warehouse-20-40-10-2-1';r='random-32-32-10'
p.Corpus().batch('selected',[w,r],{w:[('random',9,210),('random',6,340)],r:[('random',6,100)]})
