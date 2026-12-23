/* Fast reader of NOAA ISD files. usage: isdparse FILE.gz ... > records
 * Each record: minutes since 1970 UTC (double), then floats: temperature, synoptic flag, dew point, wind, cloud (0-1), rain intensity; NaN = missing.
 * Same rules as world.py and extras.py. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <ctype.h>
#include <zlib.h>
static long dayno(int y,int m,int d){y-=m<=2;long e=(y>=0?y:y-399)/400;unsigned yo=y-e*400,dy=(153*(m+(m>2?-3:9))+2)/5+d-1,de=yo*365+yo/4-yo/100+dy;return e*146097+(long)de-719468;}
static int num(const char*s,int n){int v=0,g=1,i=0;if(*s=='-'){g=-1;i=1;}else if(*s=='+')i=1;for(;i<n;i++){if(!isdigit((unsigned char)s[i]))return -99999;v=v*10+s[i]-'0';}return g*v;}
static float wet(int c,int autom){
  static const float A4[]={1,1,3,.4,1,3,1,1,1,1},A6[]={1,1,3,3,6,6,1,3,1,2},A7[]={.7,.7,1.5,1.5,3,3,.2,.5,.2,.5},A8[]={1.5,4,8,1.5,3,1,2.5,1.5,3,2},A9[]={3,2,5,2,3,4,4,8,2,8};
  if(autom&&c>=40&&c<50)return A4[c-40]; if(c>=50&&c<60)return c%10<4?.4f:.8f; if(c>=60&&c<70)return A6[c-60]; if(c>=70&&c<80)return A7[c-70]; if(c>=80&&c<90)return A8[c-80]; if(c>=90)return A9[c-90]; return 0;}
int main(int n,char**v){
  static char l[1<<16];
  for(int f=1;f<n;f++){gzFile g=gzopen(v[f],"rb");if(!g)continue;gzbuffer(g,1<<18);
    while(gzgets(g,l,sizeof l)){size_t L=strlen(l);if(L<105)continue;int y=num(l+15,4),m=num(l+19,2),d=num(l+21,2),H=num(l+23,2),M=num(l+25,2);if(y<1900||m<1||m>12||d<1||d>31||H<0||M<0)continue;
      double t=dayno(y,m,d)*1440.0+H*60+M;float o[6];for(int i=0;i<6;i++)o[i]=NAN;
      int x=num(l+87,5);if(x!=9999&&x!=-99999&&l[92]!='3'&&l[92]!='7')o[0]=x/10.f;
      o[1]=!strncmp(l+41,"FM-12",5);
      x=num(l+93,5);if(x!=9999&&x!=-99999&&l[98]!='3'&&l[98]!='7')o[2]=x/10.f;
      x=num(l+65,4);if(x!=9999&&x!=-99999&&l[69]!='3'&&l[69]!='7')o[3]=x/10.f;
      char*a=l+105,*r=strstr(a,"REM");if(r)*r=0;
      int gd=-1,gf=-1,ga=-1;float w=0;int hasgd=strstr(a,"GD1")!=0;
      for(char*p=a;p[0]&&p[1]&&p[2]&&p[3];p++){ if(!isdigit((unsigned char)p[2])||!isdigit((unsigned char)p[3]))continue;
        char q=p[2];int two=p[4]&&isdigit((unsigned char)p[4]);
        if(p[0]=='G'&&p[1]=='D'&&q>='1'&&q<='6'){if(p[3]<'5'&&p[3]-'0'>gd)gd=p[3]-'0';}
        else if(!two)continue;
        else if(p[0]=='G'&&p[1]=='F'&&q=='1'){if(gf<0)gf=num(p+3,2);}
        else if(p[0]=='G'&&p[1]=='A'&&q>='1'&&q<='6'){int k=num(p+3,2);if(k<10&&k>ga)ga=k;}
        else if(p[0]=='M'&&p[1]=='W'&&q>='1'&&q<='7'){float k=wet(num(p+3,2),0);if(k>w)w=k;}
        else if(p[0]=='A'&&p[1]=='W'&&q>='1'&&q<='4'){float k=wet(num(p+3,2),1);if(k>w)w=k;}}
      static const float OK[]={0,1.5,3.5,6,8};
      if(hasgd&&gd>=0)o[4]=OK[gd]/8;
      else{int k=gf<0?99:gf;if(k==9)k=8;if(k<=9)o[4]=k/8.f;else if(ga>=0)o[4]=(ga>8?8:ga)/8.f;else if(strncmp(l+41,"FM-12",5))o[4]=.5f/8;}
      o[5]=w;fwrite(&t,8,1,stdout);fwrite(o,4,6,stdout);}
    gzclose(g);}
  return 0;}
