/* Wind direction, gusts and thunder from NOAA ISD files. usage: isdwind FILE.gz ... > records
 * Each record: minutes since 1970 UTC (double), then floats: direction (deg from, -1 calm, -2 variable), mean wind (m/s), gust (m/s, NaN = none reported), thunder (0/1), routine report (0/1).
 * Thunder: present-weather codes MW 17, 29, 91-99; AW 26, 90-96; AU descriptor 7. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <ctype.h>
#include <zlib.h>
static long dayno(int y,int m,int d){y-=m<=2;long e=(y>=0?y:y-399)/400;unsigned yo=y-e*400,dy=(153*(m+(m>2?-3:9))+2)/5+d-1,de=yo*365+yo/4-yo/100+dy;return e*146097+(long)de-719468;}
static int num(const char*s,int n){int v=0;for(int i=0;i<n;i++){if(!isdigit((unsigned char)s[i]))return -1;v=v*10+s[i]-'0';}return v;}
int main(int n,char**v){
  static char l[1<<16];
  for(int f=1;f<n;f++){gzFile g=gzopen(v[f],"rb");if(!g)continue;gzbuffer(g,1<<18);
    while(gzgets(g,l,sizeof l)){size_t L=strlen(l);if(L<105)continue;int y=num(l+15,4),m=num(l+19,2),d=num(l+21,2),H=num(l+23,2),M=num(l+25,2);if(y<1900||m<1||m>12||d<1||d>31||H<0||M<0)continue;
      double t=dayno(y,m,d)*1440.0+H*60+M;float o[5]={NAN,NAN,NAN,0,0};
      int x=num(l+65,4);if(x>=0&&x!=9999&&l[69]!='3'&&l[69]!='7')o[1]=x/10.f;
      int a=num(l+60,3);if(l[64]=='C'||o[1]==0)o[0]=-1;else if(l[64]=='V')o[0]=-2;else if(a>=0&&a<=360&&l[63]!='3'&&l[63]!='7')o[0]=a%360;
      o[4]=!strncmp(l+41,"FM-15",5)||!strncmp(l+41,"FM-12",5);
      char*p=l+105,*r=strstr(p,"REM");if(r)*r=0;
      char*q=strstr(p,"OC1");if(q){int k=num(q+3,4);if(k>=50&&k<1100&&q[7]!='3'&&q[7]!='7'&&(!(o[1]>=0)||k/10.f>=o[1]))o[2]=k/10.f;}
      for(;p[0]&&p[1]&&p[2]&&p[3]&&p[4];p++){ if(!isdigit((unsigned char)p[2])||!isdigit((unsigned char)p[3])||!isdigit((unsigned char)p[4]))continue; int c=num(p+3,2);
        if(p[0]=='M'&&p[1]=='W'&&(c==17||c==29||(c>=91&&c<=99)))o[3]=1;
        else if(p[0]=='A'&&p[1]=='W'&&(c==26||(c>=90&&c<=96)))o[3]=1;
        else if(p[0]=='A'&&p[1]=='U'&&p[4]=='7')o[3]=1;}
      fwrite(&t,8,1,stdout);fwrite(o,4,5,stdout);}
    gzclose(g);}
  return 0;}
