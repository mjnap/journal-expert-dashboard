//+------------------------------------------------------------------+
//|                                          TradingJournalEA.mq5    |
//|                     Automated Trading Journal for local API      |
//+------------------------------------------------------------------+
#property copyright "Trading Journal"
#property version   "1.00"
#property strict

input string InpApiUrl       = "http://127.0.0.1:8787/api/trades"; // API endpoint
input string InpQueueFile    = "TradingJournalQueue.json";         // Offline queue file (MQL5/Files)
input string InpSentFile     = "TradingJournalSent.txt";           // Sent position IDs
input int    InpPollSeconds  = 30;                                 // Retry / rescan interval
input int    InpHistoryDays  = 90;                                 // History lookback days

datetime g_last_poll = 0;

//+------------------------------------------------------------------+
struct PositionAgg
  {
   ulong             position_id;
   string            symbol;
   long              direction;      // 1 buy, -1 sell
   datetime          entry_time;
   datetime          exit_time;
   double            volume_in;
   double            volume_out;
   double            profit;
   double            commission;
   double            swap;
   double            entry_price_vol; // sum(price*vol)
   double            sl_price;
   bool              has_sl;
  };

//+------------------------------------------------------------------+
int OnInit()
  {
   Print("TradingJournalEA started. API=", InpApiUrl);
   EventSetTimer(MathMax(5, InpPollSeconds));
   ScanAndProcess();
   return(INIT_SUCCEEDED);
  }

//+------------------------------------------------------------------+
void OnDeinit(const int reason)
  {
   EventKillTimer();
  }

//+------------------------------------------------------------------+
void OnTimer()
  {
   ScanAndProcess();
   FlushQueue();
  }

//+------------------------------------------------------------------+
void OnTradeTransaction(const MqlTradeTransaction &trans,
                        const MqlTradeRequest &request,
                        const MqlTradeResult &result)
  {
   if(trans.type == TRADE_TRANSACTION_DEAL_ADD ||
      trans.type == TRADE_TRANSACTION_HISTORY_ADD)
     {
      ScanAndProcess();
      FlushQueue();
     }
  }

//+------------------------------------------------------------------+
bool IsUsDst(datetime utc_time)
  {
   MqlDateTime dt;
   TimeToStruct(utc_time, dt);
   int year = dt.year;

   // Second Sunday of March 02:00 local standard -> DST starts
   // First Sunday of November 02:00 local daylight -> DST ends
   datetime dst_start = NthWeekday(year, 3, 0, 2) + 2 * 3600; // March, Sunday, 2nd
   datetime dst_end   = NthWeekday(year, 11, 0, 1) + 2 * 3600; // November, Sunday, 1st

   // Compare using Eastern Standard offset approximation on UTC
   // Convert candidate boundaries from "local EST/EDT wall" to UTC:
   // start boundary is 02:00 EST = 07:00 UTC
   // end boundary is 02:00 EDT = 06:00 UTC
   datetime start_utc = NthWeekday(year, 3, 0, 2) + 7 * 3600;
   datetime end_utc   = NthWeekday(year, 11, 0, 1) + 6 * 3600;
   return (utc_time >= start_utc && utc_time < end_utc);
  }

//+------------------------------------------------------------------+
datetime NthWeekday(int year, int month, int weekday, int nth)
  {
   // weekday: 0=Sun ... 6=Sat (MqlDateTime.day_of_week)
   MqlDateTime dt;
   dt.year = year;
   dt.mon = month;
   dt.day = 1;
   dt.hour = 0;
   dt.min = 0;
   dt.sec = 0;
   datetime first = StructToTime(dt);
   TimeToStruct(first, dt);
   int first_w = dt.day_of_week;
   int day = 1 + ((weekday - first_w + 7) % 7) + (nth - 1) * 7;
   dt.day = day;
   return StructToTime(dt);
  }

//+------------------------------------------------------------------+
string FormatNyTime(datetime server_time)
  {
   // Convert broker/server time to UTC using TimeGMTOffset, then to America/New_York
   datetime utc = server_time - TimeGMTOffset(); // TimeGMTOffset = TimeCurrent-TimeGMT? 
   // Documentation: TimeGMTOffset returns difference TimeCurrent()-TimeGMT() in seconds? 
   // Actually TimeGMTOffset() = TimeGMT() - TimeLocal()? Let's use TimeTradeServer/TimeGMT.
   // Safer: utc = TimeGMT() + (server_time - TimeTradeServer()) when called live.
   // For historical deals, DEAL_TIME is in server time.
   long offset_server_to_utc = (long)TimeGMT() - (long)TimeTradeServer();
   utc = (datetime)((long)server_time + offset_server_to_utc);

   int ny_offset = IsUsDst(utc) ? -4 * 3600 : -5 * 3600;
   datetime ny = (datetime)((long)utc + ny_offset);
   return TimeToString(ny, TIME_DATE | TIME_SECONDS);
  }

//+------------------------------------------------------------------+
string IsoNyTime(datetime server_time)
  {
   long offset_server_to_utc = (long)TimeGMT() - (long)TimeTradeServer();
   datetime utc = (datetime)((long)server_time + offset_server_to_utc);
   bool dst = IsUsDst(utc);
   int ny_offset = dst ? -4 * 3600 : -5 * 3600;
   datetime ny = (datetime)((long)utc + ny_offset);
   MqlDateTime dt;
   TimeToStruct(ny, dt);
   string iso = StringFormat("%04d-%02d-%02dT%02d:%02d:%02d",
                             dt.year, dt.mon, dt.day, dt.hour, dt.min, dt.sec);
   return iso;
  }

//+------------------------------------------------------------------+
string JsonEscape(string s)
  {
   string out = s;
   StringReplace(out, "\\", "\\\\");
   StringReplace(out, "\"", "\\\"");
   StringReplace(out, "\n", "\\n");
   StringReplace(out, "\r", "\\r");
   return out;
  }

//+------------------------------------------------------------------+
bool WasSent(ulong position_id)
  {
   int h = FileOpen(InpSentFile, FILE_READ | FILE_TXT | FILE_ANSI | FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_COMMON);
   if(h == INVALID_HANDLE)
      return false;
   string key = IntegerToString((long)position_id);
   bool found = false;
   while(!FileIsEnding(h))
     {
      string line = FileReadString(h);
      StringTrimLeft(line);
      StringTrimRight(line);
      if(line == key)
        {
         found = true;
         break;
        }
     }
   FileClose(h);
   return found;
  }

//+------------------------------------------------------------------+
void MarkSent(ulong position_id)
  {
   if(WasSent(position_id))
      return;
   int h = FileOpen(InpSentFile, FILE_READ | FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_COMMON);
   if(h == INVALID_HANDLE)
      h = FileOpen(InpSentFile, FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_COMMON);
   if(h == INVALID_HANDLE)
     {
      Print("Cannot open sent file: ", GetLastError());
      return;
     }
   FileSeek(h, 0, SEEK_END);
   FileWriteString(h, IntegerToString((long)position_id) + "\n");
   FileClose(h);
  }

//+------------------------------------------------------------------+
void QueueAppend(const string json)
  {
   int h = FileOpen(InpQueueFile, FILE_READ | FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_COMMON);
   if(h == INVALID_HANDLE)
      h = FileOpen(InpQueueFile, FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_COMMON);
   if(h == INVALID_HANDLE)
     {
      Print("Cannot open queue file: ", GetLastError());
      return;
     }
   FileSeek(h, 0, SEEK_END);
   FileWriteString(h, json + "\n");
   FileClose(h);
  }

//+------------------------------------------------------------------+
bool HttpPostJson(const string json)
  {
   char data[];
   char result[];
   string headers = "Content-Type: application/json\r\n";
   StringToCharArray(json, data, 0, WHOLE_ARRAY, CP_UTF8);
   // remove trailing null if present
   int n = ArraySize(data);
   if(n > 0 && data[n - 1] == 0)
      ArrayResize(data, n - 1);

   ResetLastError();
   int code = WebRequest("POST", InpApiUrl, headers, 5000, data, result, headers);
   if(code == -1)
     {
      int err = GetLastError();
      // MT5 allow-list needs origin only, e.g. http://127.0.0.1:8787  (NO /api/trades)
      string allow = InpApiUrl;
      int slash = StringFind(allow, "/", 8); // after http:// or https://
      if(slash > 0)
         allow = StringSubstr(allow, 0, slash);
      Print("WebRequest failed err=", err,
            " | Enable Allow WebRequest and add EXACTLY this URL (no path): ", allow);
      return false;
     }
   if(code < 200 || code >= 300)
     {
      Print("API HTTP ", code, " body=", CharArrayToString(result));
      return false;
     }
   return true;
  }

//+------------------------------------------------------------------+
void SendOrQueue(const string json, ulong position_id)
  {
   if(HttpPostJson(json))
     {
      MarkSent(position_id);
      Print("Trade sent position_id=", position_id);
     }
   else
     {
      QueueAppend(json);
      Print("Queued offline position_id=", position_id);
     }
  }

//+------------------------------------------------------------------+
void FlushQueue()
  {
   int h = FileOpen(InpQueueFile, FILE_READ | FILE_TXT | FILE_ANSI | FILE_COMMON);
   if(h == INVALID_HANDLE)
      return;
   string lines[];
   int count = 0;
   while(!FileIsEnding(h))
     {
      string line = FileReadString(h);
      StringTrimLeft(line);
      StringTrimRight(line);
      if(StringLen(line) == 0)
         continue;
      ArrayResize(lines, count + 1);
      lines[count++] = line;
     }
   FileClose(h);
   if(count == 0)
      return;

   string remain = "";
   for(int i = 0; i < count; i++)
     {
      // extract position_id roughly for mark
      ulong pid = 0;
      int p = StringFind(lines[i], "\"position_id\":\"");
      if(p >= 0)
        {
         int start = p + 16;
         int end = StringFind(lines[i], "\"", start);
         if(end > start)
            pid = (ulong)StringToInteger(StringSubstr(lines[i], start, end - start));
        }
      if(HttpPostJson(lines[i]))
        {
         if(pid > 0)
            MarkSent(pid);
        }
      else
        {
         remain += lines[i] + "\n";
        }
     }
   // rewrite queue
   FileDelete(InpQueueFile, FILE_COMMON);
   if(StringLen(remain) > 0)
     {
      int w = FileOpen(InpQueueFile, FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_COMMON);
      if(w != INVALID_HANDLE)
        {
         FileWriteString(w, remain);
         FileClose(w);
        }
     }
  }

//+------------------------------------------------------------------+
string BuildJson(const PositionAgg &agg)
  {
   double net = agg.profit + agg.commission + agg.swap;
   string result = "Break Even";
   if(net > 0.0000001)
      result = "Win";
   else if(net < -0.0000001)
      result = "Loss";

   string direction = (agg.direction >= 0) ? "Buy" : "Sell";
   double risk = 0.0;
   bool has_risk = false;
   double realized_r = 0.0;
   bool has_r = false;

   if(agg.has_sl && agg.volume_in > 0 && agg.sl_price > 0)
     {
      double avg_entry = agg.entry_price_vol / agg.volume_in;
      double point = SymbolInfoDouble(agg.symbol, SYMBOL_POINT);
      double tick_size = SymbolInfoDouble(agg.symbol, SYMBOL_TRADE_TICK_SIZE);
      double tick_value = SymbolInfoDouble(agg.symbol, SYMBOL_TRADE_TICK_VALUE);
      if(point > 0 && tick_size > 0 && tick_value > 0)
        {
         double price_diff = MathAbs(avg_entry - agg.sl_price);
         risk = (price_diff / tick_size) * tick_value * agg.volume_in;
         if(risk > 0)
           {
            has_risk = true;
            realized_r = net / risk;
            has_r = true;
           }
        }
     }

   string risk_json = has_risk ? DoubleToString(risk, 2) : "null";
   string r_json = has_r ? DoubleToString(realized_r, 4) : "null";

   string json = "{";
   json += "\"position_id\":\"" + IntegerToString((long)agg.position_id) + "\",";
   json += "\"account_number\":\"" + IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN)) + "\",";
   json += "\"account_name\":\"" + JsonEscape(AccountInfoString(ACCOUNT_NAME)) + "\",";
   json += "\"broker\":\"" + JsonEscape(AccountInfoString(ACCOUNT_COMPANY)) + "\",";
   json += "\"symbol\":\"" + JsonEscape(agg.symbol) + "\",";
   json += "\"direction\":\"" + direction + "\",";
   json += "\"entry_time_ny\":\"" + IsoNyTime(agg.entry_time) + "\",";
   json += "\"exit_time_ny\":\"" + IsoNyTime(agg.exit_time) + "\",";
   json += "\"result\":\"" + result + "\",";
   json += "\"volume\":" + DoubleToString(agg.volume_in, 2) + ",";
   json += "\"net_profit\":" + DoubleToString(net, 2) + ",";
   json += "\"commission\":" + DoubleToString(agg.commission, 2) + ",";
   json += "\"swap\":" + DoubleToString(agg.swap, 2) + ",";
   json += "\"risk_amount\":" + risk_json + ",";
   json += "\"realized_r\":" + r_json;
   json += "}";
   return json;
  }

//+------------------------------------------------------------------+
void ScanAndProcess()
  {
   datetime from = TimeCurrent() - (datetime)InpHistoryDays * 24 * 3600;
   if(!HistorySelect(from, TimeCurrent() + 60))
     {
      Print("HistorySelect failed");
      return;
     }

   PositionAgg aggs[];
   int agg_count = 0;

   int total = HistoryDealsTotal();
   for(int i = 0; i < total; i++)
     {
      ulong ticket = HistoryDealGetTicket(i);
      if(ticket == 0)
         continue;
      long entry = HistoryDealGetInteger(ticket, DEAL_ENTRY);
      if(entry != DEAL_ENTRY_IN && entry != DEAL_ENTRY_OUT && entry != DEAL_ENTRY_INOUT && entry != DEAL_ENTRY_OUT_BY)
         continue;
      long dtype = HistoryDealGetInteger(ticket, DEAL_TYPE);
      if(dtype != DEAL_TYPE_BUY && dtype != DEAL_TYPE_SELL)
         continue;

      ulong pos_id = (ulong)HistoryDealGetInteger(ticket, DEAL_POSITION_ID);
      if(pos_id == 0)
         continue;

      int idx = -1;
      for(int a = 0; a < agg_count; a++)
        {
         if(aggs[a].position_id == pos_id)
           {
            idx = a;
            break;
           }
        }
      if(idx < 0)
        {
         ArrayResize(aggs, agg_count + 1);
         idx = agg_count;
         ZeroMemory(aggs[idx]);
         aggs[idx].position_id = pos_id;
         aggs[idx].symbol = HistoryDealGetString(ticket, DEAL_SYMBOL);
         aggs[idx].entry_time = 0;
         aggs[idx].exit_time = 0;
         aggs[idx].direction = 0;
         aggs[idx].has_sl = false;
         agg_count++;
        }

      double vol = HistoryDealGetDouble(ticket, DEAL_VOLUME);
      double price = HistoryDealGetDouble(ticket, DEAL_PRICE);
      double profit = HistoryDealGetDouble(ticket, DEAL_PROFIT);
      double commission = HistoryDealGetDouble(ticket, DEAL_COMMISSION);
      double swap = HistoryDealGetDouble(ticket, DEAL_SWAP);
      datetime t = (datetime)HistoryDealGetInteger(ticket, DEAL_TIME);

      aggs[idx].profit += profit;
      aggs[idx].commission += commission;
      aggs[idx].swap += swap;

      bool is_in = (entry == DEAL_ENTRY_IN || entry == DEAL_ENTRY_INOUT);
      bool is_out = (entry == DEAL_ENTRY_OUT || entry == DEAL_ENTRY_OUT_BY || entry == DEAL_ENTRY_INOUT);

      if(is_in)
        {
         aggs[idx].volume_in += vol;
         aggs[idx].entry_price_vol += price * vol;
         if(aggs[idx].entry_time == 0 || t < aggs[idx].entry_time)
            aggs[idx].entry_time = t;
         // direction from first in deal
         if(aggs[idx].direction == 0)
            aggs[idx].direction = (dtype == DEAL_TYPE_BUY) ? 1 : -1;
        }
      if(is_out)
        {
         // For INOUT, half counting avoided: volume out uses full deal volume of close portion.
         // DEAL_ENTRY_INOUT is rare; treat volume as both.
         if(entry != DEAL_ENTRY_INOUT)
            aggs[idx].volume_out += vol;
         else
            aggs[idx].volume_out += vol; // still count once for closed side approximation
         if(aggs[idx].exit_time == 0 || t > aggs[idx].exit_time)
            aggs[idx].exit_time = t;
        }
     }

   // Enrich SL from current/history positions if possible
   for(int i = 0; i < agg_count; i++)
     {
      if(MathAbs(aggs[i].volume_in - aggs[i].volume_out) > 0.0000001)
         continue; // still open / partial incomplete aggregate
      if(aggs[i].volume_in <= 0)
         continue;
      if(WasSent(aggs[i].position_id))
         continue;

      // Try to read SL from deals comment is unreliable; leave has_sl false unless found in open history orders
      // Optional: scan history orders for position
      if(HistorySelectByPosition(aggs[i].position_id))
        {
         int orders = HistoryOrdersTotal();
         for(int o = 0; o < orders; o++)
           {
            ulong ot = HistoryOrderGetTicket(o);
            if(ot == 0)
               continue;
            double sl = HistoryOrderGetDouble(ot, ORDER_SL);
            if(sl > 0)
              {
               aggs[i].sl_price = sl;
               aggs[i].has_sl = true;
               break;
              }
           }
         // restore broad history
         HistorySelect(from, TimeCurrent() + 60);
        }

      string json = BuildJson(aggs[i]);
      SendOrQueue(json, aggs[i].position_id);
     }

   g_last_poll = TimeCurrent();
  }

//+------------------------------------------------------------------+
void OnTick()
  {
   // keep chart alive; main work on timer/transactions
  }
//+------------------------------------------------------------------+
